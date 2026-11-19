import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { collection, config, dbRequest, documentId, queryEqual, verifyJwt } from "@/lib/appwrite";

type Doc = Record<string, unknown> & { $id: string };
type List = { rows: Doc[]; total: number };
const mediaBucket = "afterhours-media";

async function list(name: string, field?: string, value?: string, order?: { field: string; direction: "asc" | "desc" }) {
  const documents: Doc[] = [];
  let total = 0;
  // Appwrite returns at most 100 rows per request here. Page through every matching row
  // so relationship checks and moderation limits do not silently stop at the first page.
  for (let offset = 0; ; offset += 100) {
    const params = new URLSearchParams({ limit: "100", offset: String(offset) });
    if (field && value) params.append("queries[]", queryEqual(field, value));
    if (order) params.append("queries[]", JSON.stringify({ method: order.direction === "desc" ? "orderDesc" : "orderAsc", attribute: order.field }));
    const result = await dbRequest<List>(`${collection(name)}?${params.toString()}`);
    total = result.total;
    documents.push(...result.rows);
    if (result.rows.length < 100 || documents.length >= total) break;
    if (offset >= 100_000) throw new Error("Too many records to load safely. Please narrow the request.");
  }
  return { documents, total };
}
async function create(name: string, data: Record<string, unknown>, id = documentId()) {
  return dbRequest<Doc>(collection(name), "POST", { rowId: id, data, permissions: [] });
}
const validId = (id: string) => /^[a-zA-Z0-9._-]{1,36}$/.test(id);
async function update(name: string, id: string, data: Record<string, unknown>) {
  return dbRequest<Doc>(`${collection(name)}/${id}`, "PATCH", { data });
}
async function remove(name: string, id: string) {
  return dbRequest(`${collection(name)}/${id}`, "DELETE");
}
async function uploadImage(dataUrl: string, name: string) {
  const encoded = dataUrl.match(/^data:image\/webp;base64,([a-z0-9+/]+={0,2})$/i)?.[1];
  if (!encoded || dataUrl.length > 190_000) throw new Error("Choose a smaller WebP image and try again.");
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") {
    throw new Error("That image could not be verified. Please choose another one.");
  }
  const form = new FormData();
  form.append("fileId", documentId());
  form.append("file", new Blob([bytes], { type: "image/webp" }), name);
  const { endpoint, project, key } = config();
  const response = await fetch(`${endpoint}/storage/buckets/${mediaBucket}/files`, {
    method: "POST",
    headers: { "X-Appwrite-Project": project, "X-Appwrite-Key": key },
    body: form,
    cache: "no-store",
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "Couldn't save the image.");
  return String(result.$id);
}
async function removeImage(id: string) {
  if (!id) return;
  const { endpoint, project, key } = config();
  const response = await fetch(`${endpoint}/storage/buckets/${mediaBucket}/files/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "X-Appwrite-Project": project, "X-Appwrite-Key": key },
    cache: "no-store",
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.message || "Couldn't remove the previous image.");
  }
}
async function removeAllFor(name: string, field: string, value: string) {
  let deleted = 0;
  for (;;) {
    const params = new URLSearchParams();
    params.append("queries[]", queryEqual(field, value));
    params.set("limit", "100");
    const result = await dbRequest<List>(`${collection(name)}?${params.toString()}`);
    if (result.rows.length === 0) return deleted;
    for (const row of result.rows) {
      await remove(name, row.$id);
      deleted++;
    }
  }
}
const profile = async (id: string) => {
  try { return await dbRequest<Doc>(`${collection("profiles")}/${id}`); } catch { return null; }
};
const isFriend = async (a: string, b: string) => {
  const [outgoing, incoming, blocksOut, blocksIn] = await Promise.all([list("friendships", "from", a), list("friendships", "from", b), list("blocks", "from", a), list("blocks", "from", b)]);
  if ([...blocksOut.documents, ...blocksIn.documents].some((d) => (d.from === a && d.to === b) || (d.from === b && d.to === a))) return false;
  return [...outgoing.documents, ...incoming.documents].some((d) => d.status === "accepted" && ((d.from === a && d.to === b) || (d.from === b && d.to === a)));
};
async function authorizedConversation(id: string, userId: string) {
  if (!/^[a-zA-Z0-9._-]{1,36}$/.test(id)) throw new Error("Choose a valid conversation.");
  let convo: Doc;
  try { convo = await dbRequest<Doc>(`${collection("conversations")}/${encodeURIComponent(id)}`); }
  catch { throw new Error("Conversation not found"); }
  if (convo.kind === "group") {
    const members = await list("memberships", "conversationId", id);
    if (!members.documents.some((d) => d.userId === userId && !d.leftAt)) throw new Error("You no longer have access to this group");
  } else {
    const pair = (convo.participants as string[]) || [];
    if (!pair.includes(userId) || pair.length !== 2 || !(await isFriend(pair[0], pair[1]))) throw new Error("You are not authorized to read this conversation");
  }
  return convo;
}

export async function POST(request: NextRequest) {
  try {
    const jwt = (await cookies()).get("anon_session")?.value;
    if (!jwt) return NextResponse.json({ error: "Sign in to continue" }, { status: 401 });
    const user = await verifyJwt(jwt);
    const input = await request.json();
    const action = input.action as string;
    const me = user.$id;

    if (action === "bootstrap") {
      const p = await profile(me);
      const [outgoingFriends, incomingFriends] = await Promise.all([list("friendships", "from", me), list("friendships", "to", me)]);
      const friends = { documents: [...outgoingFriends.documents, ...incomingFriends.documents] };
      const invites = await list("invitations", "to", me);
      const memberships = await list("memberships", "userId", me);
      const readStates = await list("read_states", "userId", me);
      const conversations = await list("conversations");
      const visible = await Promise.all(conversations.documents.filter((c) => c.kind === "group"
        ? memberships.documents.some((m) => m.conversationId === c.$id && !m.leftAt)
        : ((c.participants as string[]) || []).includes(me))
        .map(async (c) => c.kind === "group" || (c.participants as string[]).length === 2 && await isFriend(me, (c.participants as string[]).find((id) => id !== me) || "") ? c : null));
      const cleanConversations = await Promise.all(visible.filter(Boolean).map(async (conversation) => {
        if (!conversation) return null;
        const messages = await list("messages", "conversationId", conversation.$id, { field: "createdAt", direction: "desc" });
        const readAt = readStates.documents.find((state) => state.conversationId === conversation.$id)?.readAt || "";
        const visibleMessages = messages.documents.filter((message) => !(message.deletedFor as string[] | undefined)?.includes(me));
        const unreadCount = visibleMessages.filter((message) => message.senderId !== me && String(message.createdAt) > String(readAt)).length;
        const lastMessage = visibleMessages[0];
        const otherUserId = conversation.kind === "private" ? ((conversation.participants as string[]).find((id) => id !== me) || "") : "";
        const privateTitle = otherUserId ? (await profile(otherUserId))?.username : undefined;
        return { $id: conversation.$id, kind: conversation.kind,
          ...(conversation.kind === "group" ? { title: conversation.title, ownerId: conversation.ownerId } : { title: privateTitle, otherUserId }),
          preview: lastMessage ? String(lastMessage.body).slice(0, 90) : "Start a conversation",
          lastMessageMine: lastMessage?.senderId === me, lastMessageAt: lastMessage?.createdAt || "", unreadCount };
      }));
      return NextResponse.json({ user: { id: me, email: user.email, name: user.name }, profile: p,
        friends: (await Promise.all(friends.documents.filter((d) => (d.from === me || d.to === me) && d.status === "accepted")
          .map(async (d) => await isFriend(me, String(d.from === me ? d.to : d.from)) ? d : null))).filter(Boolean),
        requests: friends.documents.filter((d) => d.to === me && d.status === "pending"),
        sentRequests: friends.documents.filter((d) => d.from === me && d.status === "pending"),
        invitations: invites.documents.filter((d) => d.status === "pending"), conversations: cleanConversations.filter(Boolean) });
    }
    if (action === "create-profile") {
      const username = String(input.username || "").trim().toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new Error("Use 3–20 letters, numbers, or underscores.");
      const existing = await list("profiles", "username", username);
      if (existing.documents.some((document) => document.userId !== me)) throw new Error("That username is taken.");
      const current = await profile(me);
      const saved = current
        ? await update("profiles", me, { username })
        : await create("profiles", { userId: me, username, createdAt: new Date().toISOString() }, me);
      return NextResponse.json({ profile: saved });
    }
    if (action === "update-preferences") {
      const current = await profile(me);
      if (!current) throw new Error("Choose a username before saving your appearance.");
      const changes: Record<string, string> = {};
      if ("themeMode" in input) {
        if (input.themeMode !== "light" && input.themeMode !== "dark") throw new Error("Choose a valid theme.");
        changes.themeMode = input.themeMode;
      }
      if ("accentColor" in input) {
        const accentColor = String(input.accentColor || "");
        if (!/^#[a-f0-9]{6}$/i.test(accentColor)) throw new Error("Choose a valid accent color.");
        changes.accentColor = accentColor;
      }
      const newImages: string[] = [];
      const oldImages: string[] = [];
      try {
        for (const key of ["avatarImage", "chatBackground"] as const) {
          if (!(key in input)) continue;
          const image = String(input[key] || "");
          const oldImage = String(current[key] || "");
          if (image) {
            const fileId = await uploadImage(image, `${key}.webp`);
            changes[key] = fileId;
            newImages.push(fileId);
          } else {
            changes[key] = "";
          }
          if (oldImage && oldImage !== changes[key]) oldImages.push(oldImage);
        }
      } catch (error) {
        await Promise.all(newImages.map(removeImage));
        throw error;
      }
      if (Object.keys(changes).length === 0) throw new Error("Choose an appearance setting to update.");
      let saved: Doc;
      try {
        saved = await update("profiles", me, changes);
      } catch (error) {
        await Promise.all(newImages.map(removeImage));
        throw error;
      }
      await Promise.all(oldImages.map(removeImage));
      return NextResponse.json({ profile: saved });
    }
    if (!(await profile(me))) throw new Error("Finish your profile before using chats and invitations.");
    if (action === "search") {
      const term = String(input.term || "").trim().replace(/^@/, "").toLowerCase();
      if (term.length < 2) return NextResponse.json({ results: [] });
      const byName = await list("profiles", "username", term);
      let byUid: Doc[] = [];
      if (/^[a-f0-9]{20,36}$/i.test(term)) { const p = await profile(term); if (p) byUid = [p]; }
      const results = [...new Map([...byName.documents, ...byUid].filter((p) => p.userId !== me).map((p) => [p.userId, { userId: p.userId, username: p.username }])).values()];
      return NextResponse.json({ results });
    }
    if (action === "friend-request") {
      const to = String(input.userId || "");
      if (to === me || !(await profile(to))) throw new Error("User not found.");
      if (!(await profile(me))) throw new Error("Choose a username first.");
      if (await isFriend(me, to)) throw new Error("You are already friends.");
      const blocks = await list("blocks");
      if (blocks.documents.some((d) => (d.from === me && d.to === to) || (d.from === to && d.to === me))) throw new Error("This request cannot be sent.");
      const [outgoingRequests, incomingRequests] = await Promise.all([list("friendships", "from", me), list("friendships", "from", to)]);
      const requests = [...outgoingRequests.documents, ...incomingRequests.documents];
      const old = requests.find((d) => d.status === "pending" && ((d.from === me && d.to === to) || (d.from === to && d.to === me)));
      if (old) throw new Error("A request is already pending.");
      const recent = outgoingRequests.documents.filter((d) => Date.now() - Date.parse(String(d.createdAt)) < 60 * 60 * 1000);
      if (recent.length >= 20) throw new Error("Invitation limit reached. Try again later.");
      return NextResponse.json({ request: await create("friendships", { from: me, to, status: "pending", createdAt: new Date().toISOString() }) });
    }
    if (action === "respond-friend") {
      const requestId = String(input.id || "");
      if (!validId(requestId)) throw new Error("This request is no longer available.");
      const edge = await dbRequest<Doc>(`${collection("friendships")}/${encodeURIComponent(requestId)}`);
      if (edge.to !== me || edge.status !== "pending") throw new Error("This request is no longer available.");
      if (input.accept && (await list("blocks", "from", me)).documents.some((d) => d.to === edge.from) || input.accept && (await list("blocks", "from", String(edge.from))).documents.some((d) => d.to === me)) throw new Error("This request cannot be accepted.");
      return NextResponse.json({ request: input.accept ? await update("friendships", edge.$id, { status: "accepted", respondedAt: new Date().toISOString() }) : await remove("friendships", edge.$id) });
    }
    if (action === "open-private") {
      const other = String(input.userId || "");
      if (!(await isFriend(me, other))) throw new Error("Private chats are available to accepted friends.");
      const otherProfile = await profile(other);
      const all = await list("conversations", "kind", "private");
      const found = all.documents.find((c) => c.kind === "private" && (c.participants as string[]).includes(me) && (c.participants as string[]).includes(other));
      if (found) return NextResponse.json({ conversation: { ...found, title: otherProfile?.username || "friend" } });
      const conversation = await create("conversations", { kind: "private", participants: [me, other], createdAt: new Date().toISOString() });
      return NextResponse.json({ conversation: { ...conversation, title: otherProfile?.username || "friend" } });
    }
    if (action === "create-group") {
      const title = String(input.title || "").trim().slice(0, 48);
      if (title.length < 2) throw new Error("Group name must be at least 2 characters.");
      const conversation = await create("conversations", { kind: "group", title, ownerId: me, createdAt: new Date().toISOString() });
      try {
        await create("memberships", { conversationId: conversation.$id, userId: me, joinedAt: new Date().toISOString() });
      } catch (error) {
        await remove("conversations", conversation.$id).catch(() => undefined);
        throw error;
      }
      return NextResponse.json({ conversation });
    }
    if (action === "invite-group") {
      const conversationId = String(input.conversationId || "");
      const to = String(input.userId || "");
      await authorizedConversation(conversationId, me);
      const group = await dbRequest<Doc>(`${collection("conversations")}/${encodeURIComponent(conversationId)}`);
      if (group?.kind !== "group" || group.ownerId !== me || !(await profile(to)) || to === me) throw new Error("Only the group creator can invite a valid user.");
      const members = await list("memberships", "conversationId", conversationId);
      if (members.documents.some((d) => d.userId === to && !d.leftAt)) throw new Error("That user is already in this group.");
      const [invitations, outgoingInvitations] = await Promise.all([list("invitations", "to", to), list("invitations", "from", me)]);
      if (invitations.documents.some((d) => d.from === me && d.conversationId === conversationId && d.status === "pending")) throw new Error("An invitation is already pending.");
      const recent = outgoingInvitations.documents.filter((d) => Date.now() - Date.parse(String(d.createdAt)) < 60 * 60 * 1000);
      if (recent.length >= 20) throw new Error("Invitation limit reached. Try again later.");
      return NextResponse.json({ invitation: await create("invitations", { conversationId, from: me, to, status: "pending", createdAt: new Date().toISOString() }) });
    }
    if (action === "respond-invite") {
      const invitationId = String(input.id || "");
      if (!validId(invitationId)) throw new Error("This invitation is no longer available.");
      const inv = await dbRequest<Doc>(`${collection("invitations")}/${encodeURIComponent(invitationId)}`);
      if (inv.to !== me || inv.status !== "pending") throw new Error("This invitation is no longer available.");
      if (input.accept) {
        const group = await dbRequest<Doc>(`${collection("conversations")}/${String(inv.conversationId)}`);
        if (group.kind !== "group") throw new Error("This group is no longer available.");
        const memberships = await list("memberships", "conversationId", String(inv.conversationId));
        const active = memberships.documents.some((membership) => membership.userId === me && !membership.leftAt);
        if (!active) await create("memberships", { conversationId: inv.conversationId, userId: me, joinedAt: new Date().toISOString() });
        await update("invitations", inv.$id, { status: "accepted", respondedAt: new Date().toISOString() });
      } else await update("invitations", inv.$id, { status: "declined", respondedAt: new Date().toISOString() });
      return NextResponse.json({ ok: true });
    }
    if (action === "leave-group") {
      const conversationId = String(input.conversationId || "");
      if (!/^[a-zA-Z0-9._-]{1,36}$/.test(conversationId)) throw new Error("Choose a valid group.");
      const conversation = await dbRequest<Doc>(`${collection("conversations")}/${conversationId}`);
      if (conversation.kind !== "group") throw new Error("This conversation is not a group.");
      const members = await list("memberships", "conversationId", conversationId);
      const membership = members.documents.find((m) => m.userId === me && !m.leftAt);
      if (!membership) throw new Error("You are not an active member.");
      return NextResponse.json({ membership: await update("memberships", membership.$id, { leftAt: new Date().toISOString() }) });
    }
    if (action === "disband-group") {
      const conversationId = String(input.conversationId || "");
      if (!/^[a-zA-Z0-9._-]{1,36}$/.test(conversationId)) throw new Error("Choose a valid group.");
      const group = await dbRequest<Doc>(`${collection("conversations")}/${conversationId}`);
      if (group.kind !== "group" || group.ownerId !== me) throw new Error("Only the group creator can disband this group.");

      // Removing the group record first makes every subsequent authorization check fail closed.
      await remove("conversations", conversationId);
      await Promise.all([
        removeAllFor("messages", "conversationId", conversationId),
        removeAllFor("memberships", "conversationId", conversationId),
        removeAllFor("invitations", "conversationId", conversationId),
        removeAllFor("read_states", "conversationId", conversationId),
      ]);
      return NextResponse.json({ ok: true });
    }
    if (action === "messages") {
      const convo = await authorizedConversation(String(input.conversationId || ""), me);
      const result = await list("messages", "conversationId", convo.$id, { field: "createdAt", direction: "desc" });
      const messages = result.documents.filter((m) => !(m.deletedFor as string[] | undefined)?.includes(me)).slice(0, 100).reverse()
        .map(async ({ senderId, ...message }) => ({ ...message, isMine: senderId === me,
          ...(convo.kind === "private" ? { senderUsername: (await profile(String(senderId)))?.username || "friend" } : {}) }));
      const resolvedMessages = await Promise.all(messages);
      const states = await list("read_states", "userId", me);
      const state = states.documents.find((document) => document.conversationId === convo.$id);
      const readAt = new Date().toISOString();
      if (state) await update("read_states", state.$id, { readAt });
      else await create("read_states", { userId: me, conversationId: convo.$id, readAt });
      return NextResponse.json({ messages: resolvedMessages });
    }
    if (action === "delete-message-for-me") {
      const messageId = String(input.messageId || "");
      if (!/^[a-zA-Z0-9._-]{1,36}$/.test(messageId)) throw new Error("Choose a valid message.");
      const message = await dbRequest<Doc>(`${collection("messages")}/${encodeURIComponent(messageId)}`);
      await authorizedConversation(String(message.conversationId || ""), me);
      const deletedFor = Array.isArray(message.deletedFor) ? message.deletedFor.map(String) : [];
      if (!deletedFor.includes(me)) {
        await update("messages", messageId, { deletedFor: [...deletedFor, me] });
      }
      return NextResponse.json({ ok: true });
    }
    if (action === "send-message") {
      const conversationId = String(input.conversationId || "");
      const conversation = await authorizedConversation(conversationId, me);
      const body = String(input.body || "").trim();
      if (!body || body.length > 2000) throw new Error("Messages must be between 1 and 2,000 characters.");
      const all = await list("messages", "senderId", me);
      const recent = all.documents.filter((m) => Date.now() - Date.parse(String(m.createdAt)) < 60_000);
      if (recent.length >= 20) throw new Error("Slow down for a moment before sending another message.");
      const message = await create("messages", { conversationId, senderId: me, body, createdAt: new Date().toISOString() });
      const { senderId, ...anonymous } = message;
      return NextResponse.json({ message: { ...anonymous, isMine: senderId === me,
        ...(conversation.kind === "private" ? { senderUsername: (await profile(me))?.username || "friend" } : {}) } });
    }
    if (action === "block") {
      const to = String(input.userId || "");
      if (to === me || !(await profile(to))) throw new Error("User not found.");
      const found = (await list("blocks")).documents.find((b) => b.from === me && b.to === to);
      return NextResponse.json({ block: found || await create("blocks", { from: me, to, createdAt: new Date().toISOString() }) });
    }
    if (action === "report") {
      const target = String(input.userId || "");
      const conversationId = String(input.conversationId || "");
      const reason = String(input.reason || "").trim().slice(0, 500);
      if (!reason) throw new Error("Add a short reason for the report.");
      if (!target && !conversationId) throw new Error("Choose a user or conversation to report.");
      if (target && (target === me || !(await profile(target)))) throw new Error("Choose a valid user to report.");
      if (conversationId) {
        const conversation = await authorizedConversation(conversationId, me);
        if (target) {
          if (conversation.kind === "private") {
            if (!(conversation.participants as string[]).includes(target)) throw new Error("That user is not part of this conversation.");
          } else {
            const members = await list("memberships", "conversationId", conversationId);
            if (!members.documents.some((member) => member.userId === target)) throw new Error("That user is not part of this group.");
          }
        }
      }
      return NextResponse.json({ report: await create("reports", { reporterId: me, ...(target ? { targetId: target } : {}), ...(conversationId ? { conversationId } : {}), reason, createdAt: new Date().toISOString() }) });
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed";
    return NextResponse.json({ error: message }, { status: message.includes("Sign in") ? 401 : 400 });
  }
}
