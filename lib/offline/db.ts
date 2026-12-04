import Dexie, { type Table } from "dexie";

export type CachedMessage = {
  id: string;
  chatId: string;
  senderId: string;
  body: string;
  mediaId?: string;
  mediaName?: string;
  mediaMime?: string;
  mediaSize?: number;
  createdAt: string;
};

export type OutboxMessage = {
  operationId: string;
  chatId: string;
  recipientId: string;
  senderId: string;
  body: string;
  createdAt: string;
  status: "pending" | "failed";
  error?: string;
};

export type CachedRecipient = {
  id: string;
  username: string;
  displayName: string;
  updatedAt: string;
};

export type CachedInboxItem = {
  userId: string;
  user: { id: string; username: string; displayName: string };
  lastMessage: { body: string; createdAt: string; senderId: string };
};

export type CachedSocialPost = {
  id: string;
  feed: "for-you" | "following";
  ownerId: string;
  username: string;
  displayName: string;
  body: string;
  parentPostId?: string;
  postType: "post" | "reply" | "repost" | "quote" | "poll";
  poll?: { id: string; options: Array<{ index: number; text: string; votes: number }>; votedOptionIndex?: number };
  sourcePost?: { id: string; ownerId: string; displayName: string; username: string; body: string; createdAt: string };
  createdAt: string;
  followStatus: "none" | "pending" | "accepted";
  likeCount?: number;
  likedByMe?: boolean;
  bookmarkedByMe?: boolean;
};

export type CachedCommunity = {
  id: string;
  kind: "group" | "channel";
  name: string;
  description: string;
  createdAt: string;
};

export type CachedDraft = {
  key: string;
  body: string;
  updatedAt: string;
};

class OfflineDatabase extends Dexie {
  messages!: Table<CachedMessage, string>;
  outbox!: Table<OutboxMessage, string>;
  recipients!: Table<CachedRecipient, string>;
  inbox!: Table<CachedInboxItem, string>;
  socialPosts!: Table<CachedSocialPost, string>;
  communities!: Table<CachedCommunity, string>;
  drafts!: Table<CachedDraft, string>;

  constructor() {
    super("afterhours_offline");
    this.version(1).stores({
      messages: "id, chatId, createdAt",
      outbox: "operationId, chatId, createdAt, status",
      recipients: "id",
    });
    this.version(2).stores({
      messages: "id, chatId, createdAt",
      outbox: "operationId, chatId, createdAt, status",
      recipients: "id",
      inbox: "userId",
    });
    this.version(3).stores({
      messages: "id, chatId, createdAt",
      outbox: "operationId, chatId, createdAt, status",
      recipients: "id",
      inbox: "userId",
      socialPosts: "id, feed, createdAt",
    });
    this.version(4).stores({
      messages: "id, chatId, createdAt",
      outbox: "operationId, chatId, createdAt, status",
      recipients: "id",
      inbox: "userId",
      socialPosts: "id, feed, createdAt",
      communities: "id, kind",
    });
    this.version(5).stores({
      messages: "id, chatId, createdAt",
      outbox: "operationId, chatId, createdAt, status",
      recipients: "id",
      inbox: "userId",
      socialPosts: "id, feed, createdAt",
      communities: "id, kind",
      drafts: "key",
    });
  }
}

let dbInstance: OfflineDatabase | null = null;

function getDb(): OfflineDatabase | null {
  if (typeof window === "undefined") return null;
  if (!dbInstance) dbInstance = new OfflineDatabase();
  return dbInstance;
}

export function chatIdFor(userA: string, userB: string): string {
  return [userA, userB].sort().join(":");
}

export async function getDraft(key: string): Promise<string> {
  const db = getDb();
  if (!db) return "";
  const row = await db.drafts.get(key);
  return row?.body ?? "";
}

export async function saveDraft(key: string, body: string) {
  const db = getDb();
  if (!db) return;
  if (!body.trim()) {
    await db.drafts.delete(key);
    return;
  }
  await db.drafts.put({ key, body, updatedAt: new Date().toISOString() });
}

export async function clearOfflineCache() {
  const db = getDb();
  if (!db) return;
  await Promise.all([
    db.messages.clear(),
    db.outbox.clear(),
    db.recipients.clear(),
    db.inbox.clear(),
    db.socialPosts.clear(),
    db.communities.clear(),
    db.drafts.clear(),
  ]);
}

export async function getCachedCommunities(kind: "group" | "channel"): Promise<Array<Omit<CachedCommunity, "kind">>> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.communities.where("kind").equals(kind).toArray();
  return rows.map(({ id, name, description, createdAt }) => ({ id, name, description, createdAt }));
}

export async function saveCachedCommunities(
  kind: "group" | "channel",
  communities: Array<Omit<CachedCommunity, "kind">>,
) {
  const db = getDb();
  if (!db) return;
  await db.transaction("rw", db.communities, async () => {
    await db.communities.where("kind").equals(kind).delete();
    if (communities.length > 0) {
      await db.communities.bulkPut(communities.map((c) => ({ ...c, kind })));
    }
  });
}

export async function getCachedSocialFeed(feed: "for-you" | "following"): Promise<Array<Omit<CachedSocialPost, "feed">>> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.socialPosts.where("feed").equals(feed).toArray();
  return rows
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ id, ownerId, username, displayName, body, parentPostId, postType, sourcePost, poll, createdAt, followStatus, likeCount, likedByMe, bookmarkedByMe }) => ({
      id, ownerId, username, displayName, body, parentPostId, postType: postType ?? "post", sourcePost, poll, createdAt, followStatus, likeCount, likedByMe, bookmarkedByMe,
    }));
}

export async function saveCachedSocialFeed(
  feed: "for-you" | "following",
  posts: Array<Omit<CachedSocialPost, "feed">>,
) {
  const db = getDb();
  if (!db) return;
  await db.transaction("rw", db.socialPosts, async () => {
    await db.socialPosts.where("feed").equals(feed).delete();
    if (posts.length > 0) {
      await db.socialPosts.bulkPut(posts.map((p) => ({ ...p, feed })));
    }
  });
}

export async function getCachedInbox(): Promise<Array<{ user: { id: string; username: string; displayName: string }; lastMessage: { body: string; createdAt: string; senderId: string } }>> {
  const db = getDb();
  if (!db) return [];
  const rows = await db.inbox.toArray();
  return rows
    .sort((a, b) => b.lastMessage.createdAt.localeCompare(a.lastMessage.createdAt))
    .map(({ user, lastMessage }) => ({ user, lastMessage }));
}

export async function saveCachedInbox(
  chats: Array<{ user: { id: string; username: string; displayName: string }; lastMessage: { body: string; createdAt: string; senderId: string } }>,
) {
  const db = getDb();
  if (!db) return;
  await db.transaction("rw", db.inbox, async () => {
    await db.inbox.clear();
    if (chats.length > 0) {
      await db.inbox.bulkPut(chats.map((c) => ({ userId: c.user.id, user: c.user, lastMessage: c.lastMessage })));
    }
  });
}

export async function getCachedConversation(ownUserId: string, recipientId: string) {
  const db = getDb();
  if (!db) return { recipient: null, messages: [] as CachedMessage[], outbox: [] as OutboxMessage[] };
  const chatId = chatIdFor(ownUserId, recipientId);
  const [recipient, messages, outbox] = await Promise.all([
    db.recipients.get(recipientId),
    db.messages.where("chatId").equals(chatId).sortBy("createdAt"),
    db.outbox.where("chatId").equals(chatId).sortBy("createdAt"),
  ]);
  return { recipient: recipient ?? null, messages, outbox };
}

export async function saveCachedConversation(
  ownUserId: string,
  recipient: { id: string; username: string; displayName: string },
  messages: Array<{ id: string; senderId: string; body: string; mediaId?: string; mediaName?: string; mediaMime?: string; mediaSize?: number; createdAt: string }>,
) {
  const db = getDb();
  if (!db) return;
  const chatId = chatIdFor(ownUserId, recipient.id);
  await db.transaction("rw", db.recipients, db.messages, async () => {
    await db.recipients.put({ ...recipient, updatedAt: new Date().toISOString() });
    await db.messages.where("chatId").equals(chatId).delete();
    if (messages.length > 0) {
      await db.messages.bulkPut(messages.map((m) => ({ ...m, chatId })));
    }
  });
}

export async function enqueueOutboxMessage(ownUserId: string, recipientId: string, body: string): Promise<OutboxMessage | null> {
  const db = getDb();
  if (!db) return null;
  const item: OutboxMessage = {
    operationId: crypto.randomUUID(),
    chatId: chatIdFor(ownUserId, recipientId),
    recipientId,
    senderId: ownUserId,
    body,
    createdAt: new Date().toISOString(),
    status: "pending",
  };
  await db.outbox.put(item);
  return item;
}

export async function removeOutboxMessage(operationId: string) {
  const db = getDb();
  if (!db) return;
  await db.outbox.delete(operationId);
}

export async function markOutboxFailed(operationId: string, error: string) {
  const db = getDb();
  if (!db) return;
  await db.outbox.update(operationId, { status: "failed", error });
}

export async function resetOutboxPending(operationId: string) {
  const db = getDb();
  if (!db) return;
  await db.outbox.update(operationId, { status: "pending", error: undefined });
}

export async function flushOutboxForChat(ownUserId: string, recipientId: string): Promise<CachedMessage[]> {
  const db = getDb();
  if (!db || !navigator.onLine) return [];
  const chatId = chatIdFor(ownUserId, recipientId);
  const pending = await db.outbox.where("chatId").equals(chatId).sortBy("createdAt");
  const sent: CachedMessage[] = [];
  for (const item of pending) {
    if (item.status !== "pending") continue;
    try {
      const response = await fetch("/api/chats", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientId: item.recipientId,
          body: item.body,
          operationId: item.operationId,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        await markOutboxFailed(item.operationId, data.error || "Message could not be sent.");
        continue;
      }
      await removeOutboxMessage(item.operationId);
      const confirmed: CachedMessage = { ...data.message, chatId };
      await db.messages.put(confirmed);
      sent.push(confirmed);
    } catch {
      // Keep pending if network dropped mid-flight
      break;
    }
  }
  return sent;
}
