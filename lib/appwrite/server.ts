import "server-only";

import { randomInt, randomUUID } from "node:crypto";

const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT?.replace(/\/$/, "");
const projectId = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const apiKey = process.env.APPWRITE_API_KEY;
const databaseId = process.env.APPWRITE_DATABASE_ID;
const usersTableId = "app_users";
const messagesTableId = "messages";
const blocksTableId = "blocks";
const groupsTableId = "groups";
const groupMembersTableId = "group_members";
const groupMessagesTableId = "group_messages";
const channelsTableId = "channels";
const channelMembersTableId = "channel_members";
const channelPostsTableId = "channel_posts";
const postsTableId = "posts";
const storiesTableId = "stories";
const followsTableId = "follows";
const likesTableId = "social_likes";
const bookmarksTableId = "social_bookmarks";
const socialReportsTableId = "social_reports";
const pollsTableId = "social_polls";
const pollOptionsTableId = "social_poll_options";
const pollVotesTableId = "social_poll_votes";
const mediaBucketId = process.env.APPWRITE_STORAGE_BUCKET_ID || "media";

const ALLOWED_MEDIA_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "audio/ogg",
  "audio/mpeg",
  "audio/wav",
  "audio/webm",
  "application/pdf",
]);
const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // provisional 10 MB limit

export type AppUser = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  isPrivate: boolean;
};

export type ChatMessage = {
  id: string;
  chatId: string;
  senderId: string;
  recipientId: string;
  body: string;
  mediaId?: string;
  mediaName?: string;
  mediaMime?: string;
  mediaSize?: number;
  createdAt: string;
  expiresAt: string;
};

export type Community = { id: string; ownerId: string; name: string; description: string; createdAt: string };
export type CommunityMessage = { id: string; communityId: string; senderId: string; body: string; operationId: string; createdAt: string; expiresAt: string };
export type CommunityMember = { id: string; username: string; displayName: string; role: "owner" | "admin" | "member" };
export type SocialAudience = "everyone" | "followers";
export type SocialPost = {
  id: string;
  ownerId: string;
  displayName: string;
  username: string;
  body: string;
  parentPostId?: string;
  postType: "post" | "reply" | "repost" | "quote" | "poll";
  audience?: SocialAudience;
  shareable?: boolean;
  poll?: {
    id: string;
    options: Array<{ index: number; text: string; votes: number }>;
    votedOptionIndex?: number;
  };
  sourcePost?: { id: string; ownerId: string; displayName: string; username: string; body: string; createdAt: string };
  createdAt: string;
  followStatus: "none" | "pending" | "accepted";
  likeCount?: number;
  likedByMe?: boolean;
  bookmarkedByMe?: boolean;
};

export function extractSocialHashtags(body: string): string[] {
  return [...new Set(Array.from(body.matchAll(/(^|[^A-Za-z0-9_])#([A-Za-z0-9_]{1,40})/g), (match) => match[2].toLowerCase()))];
}

export function extractSocialMentions(body: string): string[] {
  return [...new Set(Array.from(body.matchAll(/(^|[^A-Za-z0-9_])@([A-Za-z0-9_]{3,24})/g), (match) => match[2].toLowerCase()))];
}
export type Story = {
  id: string;
  ownerId: string;
  displayName: string;
  username: string;
  mediaId: string;
  mediaName: string;
  mediaMime: string;
  audience: "everyone" | "followers";
  createdAt: string;
  expiresAt: string;
};

type MessageRow = ChatMessage & { $id: string };

type CommunityRow = Community & { $id: string };
type CommunityMessageRow = CommunityMessage & { $id: string };
type CommunityListItem = Community & { role: string };

function communityFromRow(row: CommunityRow): Community {
  return { id: row.$id, ownerId: row.ownerId, name: row.name, description: row.description, createdAt: row.createdAt };
}

function communityMessageFromRow(row: CommunityMessageRow): CommunityMessage {
  return { id: row.$id, communityId: row.communityId, senderId: row.senderId, body: row.body, operationId: row.operationId, createdAt: row.createdAt, expiresAt: row.expiresAt };
}

function newRowId() {
  return randomInt(0, 10_000_000_000).toString().padStart(10, "0");
}

function appUserFromRow(row: { $id: string; username: string; displayName: string; bio?: string | null; isPrivate: boolean }): AppUser {
  return { id: row.$id, username: row.username, displayName: row.displayName, bio: row.bio ?? "", isPrivate: row.isPrivate };
}

export class AppwriteRequestError extends Error {
  constructor(message: string, readonly status: number, readonly type?: string) {
    super(message);
    this.name = "AppwriteRequestError";
  }
}

function configuration() {
  if (!endpoint || !projectId || !apiKey || !databaseId) {
    throw new Error("Appwrite server configuration is incomplete.");
  }
  return { endpoint, projectId, apiKey, databaseId };
}

function headers(json = true, sessionSecret?: string) {
  const { projectId, apiKey } = configuration();
  return {
    ...(json ? { "Content-Type": "application/json" } : {}),
    "X-Appwrite-Project": projectId,
    "X-Appwrite-Key": apiKey,
    ...(sessionSecret ? { "X-Appwrite-Session": sessionSecret } : {}),
  };
}

async function appwrite<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { endpoint } = configuration();
  const requestHeaders = new Headers(init.headers);
  const usesUserSession = requestHeaders.has("X-Appwrite-Session");
  const finalHeaders = new Headers(headers());
  requestHeaders.forEach((value, key) => finalHeaders.set(key, value));
  if (usesUserSession) finalHeaders.delete("X-Appwrite-Key");
  const response = await fetch(`${endpoint}${path}`, {
    ...init,
    headers: finalHeaders,
    cache: "no-store",
  });
  const body = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) {
    throw new AppwriteRequestError(
      typeof body.message === "string" ? body.message : "Appwrite request failed.",
      response.status,
      typeof body.type === "string" ? body.type : undefined,
    );
  }
  return body as T;
}

export function getSessionCookieName() {
  if (!projectId) throw new Error("Appwrite project ID is not configured.");
  return `a_session_${projectId}`;
}

export async function createAuthUser(input: { email: string; password: string; displayName: string }) {
  return appwrite<{ $id: string }>("/users", {
    method: "POST",
    body: JSON.stringify({
      userId: "unique()",
      email: input.email,
      password: input.password,
      name: input.displayName,
    }),
  });
}

export async function deleteAuthUser(authUserId: string) {
  await appwrite(`/users/${encodeURIComponent(authUserId)}`, { method: "DELETE" });
}

export async function createEmailSession(email: string, password: string) {
  return appwrite<{ secret: string; expire: string; userId: string }>("/account/sessions/email", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function deleteEmailSession(sessionSecret: string) {
  const { endpoint } = configuration();
  const response = await fetch(`${endpoint}/account/sessions/current`, {
    method: "DELETE",
    headers: {
      "X-Appwrite-Project": projectId!,
      "X-Appwrite-Session": sessionSecret,
    },
    cache: "no-store",
  });
  if (!response.ok && response.status !== 401) throw new Error("Could not revoke the session.");
}

export async function getAuthIdentity(sessionSecret: string) {
  return appwrite<{ $id: string }>("/account", {
    headers: { "X-Appwrite-Session": sessionSecret, "X-Appwrite-Key": "" },
  });
}

async function createProfileRow(id: string, authUserId: string, username: string, displayName: string) {
  const { databaseId } = configuration();
  return appwrite(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows`, {
    method: "POST",
    body: JSON.stringify({
      rowId: id,
      data: { authUserId, username, displayName, bio: "", isPrivate: true },
      permissions: [],
    }),
  });
}

function profileQuery(authUserId: string) {
  const params = new URLSearchParams();
  params.append("queries[]", JSON.stringify({ method: "equal", attribute: "authUserId", values: [authUserId] }));
  params.append("queries[]", JSON.stringify({ method: "limit", values: [1] }));
  return params.toString();
}

export async function createUserProfile(authUserId: string, username: string, displayName: string) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const id = randomInt(0, 10_000_000_000).toString().padStart(10, "0");
    try {
      await createProfileRow(id, authUserId, username, displayName);
      return { id, username, displayName, bio: "", isPrivate: true } satisfies AppUser;
    } catch (error) {
      const appwriteError = error as AppwriteRequestError;
      if (appwriteError.status === 409 && appwriteError.type === "row_already_exists") continue;
      throw error;
    }
  }
  throw new Error("Could not allocate a unique user ID. Try again.");
}

async function findProfileRow(sessionSecret: string) {
  const identity = await getAuthIdentity(sessionSecret);
  const { databaseId } = configuration();
  const queries = profileQuery(identity.$id);
  const result = await appwrite<{ rows: Array<{ $id: string; username: string; displayName: string; bio?: string | null; isPrivate: boolean }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows?${queries}`,
  );
  return result.rows[0] ?? null;
}

function profileFromRow(row: NonNullable<Awaited<ReturnType<typeof findProfileRow>>>): AppUser {
  return {
    id: row.$id,
    username: row.username,
    displayName: row.displayName,
    bio: row.bio ?? "",
    isPrivate: row.isPrivate,
  };
}

export async function getUserProfile(sessionSecret: string): Promise<AppUser | null> {
  const row = await findProfileRow(sessionSecret);
  return row ? profileFromRow(row) : null;
}

export async function updateUserProfile(
  sessionSecret: string,
  updates: { displayName: string; bio: string; isPrivate: boolean },
): Promise<AppUser | null> {
  const row = await findProfileRow(sessionSecret);
  if (!row) return null;
  const { databaseId } = configuration();
  await appwrite(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(row.$id)}`,
    { method: "PATCH", body: JSON.stringify({ data: updates }) },
  );
  return { ...profileFromRow(row), ...updates };
}

function queries(values: Array<{ method: string; attribute?: string; values?: unknown[]; order?: string }>) {
  const params = new URLSearchParams();
  for (const value of values) params.append("queries[]", JSON.stringify(value));
  return params.toString();
}

function chatIdentifier(userA: string, userB: string) {
  return [userA, userB].sort().join("_");
}

function messageFromRow(row: MessageRow): ChatMessage {
  return {
    id: row.$id,
    chatId: row.chatId,
    senderId: row.senderId,
    recipientId: row.recipientId,
    body: row.body,
    mediaId: row.mediaId,
    mediaName: row.mediaName,
    mediaMime: row.mediaMime,
    mediaSize: row.mediaSize,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
  };
}

async function getBlockBetween(userA: string, userB: string) {
  const { databaseId } = configuration();
  const results = await Promise.all([userA, userB].map((blockerId) =>
    appwrite<{ rows: Array<{ $id: string; blockerId: string; blockedId: string }> }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${blocksTableId}/rows?${queries([
        { method: "equal", attribute: "blockerId", values: [blockerId] },
        { method: "equal", attribute: "blockedId", values: [blockerId === userA ? userB : userA] },
        { method: "limit", values: [1] },
      ])}`,
    ),
  ));
  return results.flatMap((result) => result.rows)[0] ?? null;
}

async function canViewSocialPost(
  userId: string,
  post: { ownerId: string; audience?: SocialAudience | null },
) {
  if (post.ownerId === userId) return true;
  if (await getBlockBetween(userId, post.ownerId)) return false;
  const { databaseId } = configuration();
  let author: { isPrivate: boolean };
  try {
    author = await appwrite<{ isPrivate: boolean }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(post.ownerId)}`,
    );
  } catch (error) {
    if ((error as AppwriteRequestError).status === 404) return false;
    throw error;
  }
  if (!author.isPrivate && (post.audience ?? "everyone") === "everyone") return true;
  const follow = await appwrite<{ rows: Array<{ status: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows?${queries([
      { method: "equal", attribute: "followerId", values: [userId] },
      { method: "equal", attribute: "followedId", values: [post.ownerId] },
      { method: "equal", attribute: "status", values: ["accepted"] },
      { method: "limit", values: [1] },
    ])}`,
  );
  return follow.rows.length > 0;
}

export type BlockedUser = {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
};

export async function listBlockedUsers(sessionSecret: string): Promise<BlockedUser[] | null> {
  const current = await getUserProfile(sessionSecret);
  if (!current) return null;
  const { databaseId } = configuration();
  const result = await appwrite<{ rows: Array<{ $id: string; blockedId: string; createdAt: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${blocksTableId}/rows?${queries([
      { method: "equal", attribute: "blockerId", values: [current.id] },
      { method: "orderDesc", attribute: "createdAt" },
      { method: "limit", values: [100] },
    ])}`,
  );
  if (!result.rows.length) return [];
  const users = await Promise.all(
    result.rows.map(async (row) => {
      try {
        const user = await appwrite<{ $id: string; username: string; displayName: string }>(
          `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(row.blockedId)}`,
        );
        return {
          id: user.$id,
          username: user.username,
          displayName: user.displayName,
          createdAt: row.createdAt,
        };
      } catch {
        return {
          id: row.blockedId,
          username: "unknown",
          displayName: "Unavailable account",
          createdAt: row.createdAt,
        };
      }
    }),
  );
  return users;
}

export async function blockUser(sessionSecret: string, targetUserId: string): Promise<{ blocked: true } | null> {
  const current = await getUserProfile(sessionSecret);
  if (!current || current.id === targetUserId) return null;
  const { databaseId } = configuration();
  try {
    await appwrite<{ $id: string }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(targetUserId)}`,
    );
  } catch (error) {
    if ((error as AppwriteRequestError).status === 404) return null;
    throw error;
  }
  const existing = await appwrite<{ rows: Array<{ $id: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${blocksTableId}/rows?${queries([
      { method: "equal", attribute: "blockerId", values: [current.id] },
      { method: "equal", attribute: "blockedId", values: [targetUserId] },
      { method: "limit", values: [1] },
    ])}`,
  );
  if (existing.rows.length) return { blocked: true };
  await appwrite(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${blocksTableId}/rows`,
    {
      method: "POST",
      body: JSON.stringify({
        rowId: newRowId(),
        data: {
          blockerId: current.id,
          blockedId: targetUserId,
          createdAt: new Date().toISOString(),
        },
      }),
    },
  );
  return { blocked: true };
}

export async function unblockUser(sessionSecret: string, targetUserId: string): Promise<{ blocked: false } | null> {
  const current = await getUserProfile(sessionSecret);
  if (!current || current.id === targetUserId) return null;
  const { databaseId } = configuration();
  const existing = await appwrite<{ rows: Array<{ $id: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${blocksTableId}/rows?${queries([
      { method: "equal", attribute: "blockerId", values: [current.id] },
      { method: "equal", attribute: "blockedId", values: [targetUserId] },
      { method: "limit", values: [1] },
    ])}`,
  );
  if (existing.rows.length) {
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${blocksTableId}/rows/${encodeURIComponent(existing.rows[0].$id)}`,
      { method: "DELETE" },
    );
  }
  return { blocked: false };
}

export async function getConversationStats(
  sessionSecret: string,
  recipientId: string,
): Promise<{ messageCount: number; latestActivity: string | null } | null> {
  const current = await getUserProfile(sessionSecret);
  if (!current || current.id === recipientId) return null;
  const { databaseId } = configuration();
  const chatId = chatIdentifier(current.id, recipientId);
  try {
    const result = await appwrite<{ total: number; rows: Array<{ createdAt: string }> }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows?${queries([
        { method: "equal", attribute: "chatId", values: [chatId] },
        { method: "orderDesc", attribute: "createdAt" },
        { method: "limit", values: [1] },
      ])}`,
    );
    return {
      messageCount: result.total,
      latestActivity: result.rows[0]?.createdAt ?? null,
    };
  } catch (error) {
    if ((error as AppwriteRequestError).status === 404) return null;
    throw error;
  }
}

export async function deleteChatMessage(
  sessionSecret: string,
  recipientId: string,
  messageId: string,
): Promise<boolean | null> {
  const current = await getUserProfile(sessionSecret);
  if (!current || current.id === recipientId) return null;
  const { databaseId } = configuration();
  try {
    const row = await appwrite<{ $id: string; chatId: string; senderId: string; mediaId?: string }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows/${encodeURIComponent(messageId)}`,
    );
    if (row.senderId !== current.id || row.chatId !== chatIdentifier(current.id, recipientId)) return null;
    if (row.mediaId) {
      await deleteMediaFile(row.mediaId);
    }
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows/${encodeURIComponent(messageId)}`,
      { method: "DELETE" },
    );
    return true;
  } catch (error) {
    if ((error as AppwriteRequestError).status === 404) return null;
    throw error;
  }
}

export async function editChatMessage(
  sessionSecret: string,
  recipientId: string,
  messageId: string,
  body: string,
): Promise<ChatMessage | null> {
  const current = await getUserProfile(sessionSecret);
  if (!current || current.id === recipientId) return null;
  const { databaseId } = configuration();
  try {
    const row = await appwrite<{ $id: string; chatId: string; senderId: string }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows/${encodeURIComponent(messageId)}`,
    );
    if (row.senderId !== current.id || row.chatId !== chatIdentifier(current.id, recipientId)) return null;
    const updated = await appwrite<MessageRow>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows/${encodeURIComponent(messageId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ data: { body } }),
      },
    );
    return {
      id: updated.$id,
      chatId: updated.chatId,
      senderId: updated.senderId,
      recipientId: updated.recipientId,
      body: updated.body,
      mediaId: updated.mediaId,
      mediaName: updated.mediaName,
      mediaMime: updated.mediaMime,
      mediaSize: updated.mediaSize,
      createdAt: updated.createdAt,
      expiresAt: updated.expiresAt,
    };
  } catch (error) {
    if ((error as AppwriteRequestError).status === 404) return null;
    throw error;
  }
}

export async function findChatRecipient(sessionSecret: string, recipientId: string): Promise<AppUser | null> {
  const current = await getUserProfile(sessionSecret);
  if (!current || current.id === recipientId) return null;
  const { databaseId } = configuration();
  try {
    const row = await appwrite<{ $id: string; username: string; displayName: string; bio?: string | null; isPrivate: boolean }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(recipientId)}`,
    );
    const [block, sharedUsername] = await Promise.all([
      getBlockBetween(current.id, recipientId),
      appwrite<{ rows: Array<{ $id: string }> }>(
        `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows?${queries([
          { method: "equal", attribute: "chatId", values: [chatIdentifier(current.id, recipientId)] },
          { method: "limit", values: [1] },
        ])}`,
      ),
    ]);
    if (block || (row.isPrivate && !sharedUsername.rows.length)) return null;
    return appUserFromRow(row);
  } catch (error) {
    if ((error as AppwriteRequestError).status === 404) return null;
    throw error;
  }
}

async function canAccessConversation(currentId: string, otherUserId: string) {
  const { databaseId } = configuration();
  const chatId = chatIdentifier(currentId, otherUserId);
  const [block, existingMessages] = await Promise.all([
    getBlockBetween(currentId, otherUserId),
    appwrite<{ rows: Array<{ $id: string }> }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows?${queries([
        { method: "equal", attribute: "chatId", values: [chatId] },
        { method: "limit", values: [1] },
      ])}`,
    ),
  ]);
  return { blocked: Boolean(block), hasHistory: existingMessages.rows.length > 0 };
}

export async function listChatMessages(
  sessionSecret: string,
  otherUserId: string,
  limit = 50,
  before?: string,
): Promise<ChatMessage[] | null> {
  const current = await getUserProfile(sessionSecret);
  if (!current || current.id === otherUserId) return null;
  const recipient = await findChatRecipient(sessionSecret, otherUserId);
  if (!recipient) return null;
  const access = await canAccessConversation(current.id, otherUserId);
  if (access.blocked || (recipient.isPrivate && !access.hasHistory)) return null;
  const { databaseId } = configuration();
  const queryList: Parameters<typeof queries>[0] = [
    { method: "equal", attribute: "chatId", values: [chatIdentifier(current.id, otherUserId)] },
    { method: "orderDesc", attribute: "createdAt" },
    { method: "limit", values: [Math.min(limit, 100)] },
  ];
  if (before) {
    queryList.push({ method: "lessThan", attribute: "createdAt", values: [before] });
  }
  const result = await appwrite<{ rows: MessageRow[] }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows?${queries(queryList)}`,
  );
  return result.rows
    .filter((row) => new Date(row.expiresAt).getTime() > Date.now() && (
      (row.senderId === current.id && row.recipientId === otherUserId) ||
      (row.senderId === otherUserId && row.recipientId === current.id)
    ))
    .map(messageFromRow)
    .reverse();
}

export async function sendChatMessage(
  sessionSecret: string,
  otherUserId: string,
  body: string,
  operationId: string,
  media?: { id: string; name: string; mime: string; size: number },
): Promise<ChatMessage | null> {
  const current = await getUserProfile(sessionSecret);
  if (!current || current.id === otherUserId) return null;
  const recipient = await findChatRecipient(sessionSecret, otherUserId);
  if (!recipient) return null;
  const access = await canAccessConversation(current.id, otherUserId);
  if (access.blocked || (recipient.isPrivate && !access.hasHistory)) return null;
  const { databaseId } = configuration();
  const chatId = chatIdentifier(current.id, otherUserId);
  const existing = await appwrite<{ rows: MessageRow[] }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows?${queries([
      { method: "equal", attribute: "chatId", values: [chatId] },
      { method: "equal", attribute: "senderId", values: [current.id] },
      { method: "equal", attribute: "operationId", values: [operationId] },
      { method: "limit", values: [1] },
    ])}`,
  );
  if (existing.rows[0]) return messageFromRow(existing.rows[0]);
  const now = new Date();
  const rowId = randomInt(0, 10_000_000_000).toString().padStart(10, "0");
  try {
    const row = await appwrite<MessageRow>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows`,
      {
        method: "POST",
        body: JSON.stringify({
          rowId,
          data: {
            chatId,
            senderId: current.id,
            recipientId: otherUserId,
            body,
            operationId,
            ...(media ? {
              mediaId: media.id,
              mediaName: media.name,
              mediaMime: media.mime,
              mediaSize: media.size,
            } : {}),
            createdAt: now.toISOString(),
            expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          },
          permissions: [],
        }),
      },
    );
    return messageFromRow(row);
  } catch (error) {
    if ((error as AppwriteRequestError).status === 409) {
      const retry = await appwrite<{ rows: MessageRow[] }>(
        `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows?${queries([
          { method: "equal", attribute: "chatId", values: [chatId] },
          { method: "equal", attribute: "senderId", values: [current.id] },
          { method: "equal", attribute: "operationId", values: [operationId] },
          { method: "limit", values: [1] },
        ])}`,
      );
      if (retry.rows[0]) return messageFromRow(retry.rows[0]);
    }
    throw error;
  }
}

export async function listRecentChats(sessionSecret: string): Promise<Array<{ user: AppUser; lastMessage: ChatMessage }> | null> {
  const current = await getUserProfile(sessionSecret);
  if (!current) return null;
  const { databaseId } = configuration();
  const result = await appwrite<{ rows: MessageRow[] }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows?${queries([
      { method: "equal", attribute: "senderId", values: [current.id] },
      { method: "orderDesc", attribute: "createdAt" },
      { method: "limit", values: [100] },
    ])}`,
  );
  const received = await appwrite<{ rows: MessageRow[] }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows?${queries([
      { method: "equal", attribute: "recipientId", values: [current.id] },
      { method: "orderDesc", attribute: "createdAt" },
      { method: "limit", values: [100] },
    ])}`,
  );
  const latest = new Map<string, ChatMessage>();
  for (const row of [...result.rows, ...received.rows]) {
    if (new Date(row.expiresAt).getTime() <= Date.now()) continue;
    const otherId = row.senderId === current.id ? row.recipientId : row.senderId;
    if (await getBlockBetween(current.id, otherId)) continue;
    const currentLatest = latest.get(otherId);
    if (!currentLatest || row.createdAt > currentLatest.createdAt) latest.set(otherId, messageFromRow(row));
  }
  const chats = await Promise.all([...latest.entries()].map(async ([otherId, lastMessage]) => {
    const user = await findChatRecipient(sessionSecret, otherId);
    return user ? { user, lastMessage } : null;
  }));
  return chats.filter((chat): chat is { user: AppUser; lastMessage: ChatMessage } => chat !== null)
    .sort((a, b) => b.lastMessage.createdAt.localeCompare(a.lastMessage.createdAt));
}

async function hasMembership(tableId: string, communityId: string, userId: string) {
  const { databaseId } = configuration();
  const result = await appwrite<{ rows: Array<{ $id: string; role: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${tableId}/rows?${queries([
      { method: "equal", attribute: tableId === groupMembersTableId ? "groupId" : "channelId", values: [communityId] },
      { method: "equal", attribute: "userId", values: [userId] },
      { method: "limit", values: [1] },
    ])}`,
  );
  return result.rows[0] ?? null;
}

export async function listCommunities(sessionSecret: string, kind: "group" | "channel") {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  const tableId = kind === "group" ? groupsTableId : channelsTableId;
  const membershipTableId = kind === "group" ? groupMembersTableId : channelMembersTableId;
  const membershipKey = kind === "group" ? "groupId" : "channelId";
  const memberships = await appwrite<{ rows: Array<{ $id: string; [key: string]: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${membershipTableId}/rows?${queries([
      { method: "equal", attribute: "userId", values: [user.id] },
      { method: "orderDesc", attribute: "joinedAt" },
      { method: "limit", values: [100] },
    ])}`,
  );
  if (!memberships.rows.length) return [];
  const rows = await Promise.all(memberships.rows.map((membership) => {
    const id = membership[membershipKey];
    if (typeof id !== "string") return Promise.resolve(null);
    return appwrite<CommunityRow>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${tableId}/rows/${encodeURIComponent(id)}`)
      .then((row): CommunityListItem => ({ ...communityFromRow(row), role: membership.role }))
      .catch(() => null);
  }));
  return rows.filter((row): row is CommunityListItem => row !== null);
}

export async function createCommunity(sessionSecret: string, kind: "group" | "channel", name: string, description: string) {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  const tableId = kind === "group" ? groupsTableId : channelsTableId;
  const membershipTableId = kind === "group" ? groupMembersTableId : channelMembersTableId;
  const membershipKey = kind === "group" ? "groupId" : "channelId";
  const now = new Date().toISOString();
  const id = newRowId();
  const row = await appwrite<CommunityRow>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${tableId}/rows`, {
    method: "POST",
    body: JSON.stringify({ rowId: id, data: { ownerId: user.id, name, description, createdAt: now }, permissions: [] }),
  });
  try {
    await appwrite(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${membershipTableId}/rows`, {
      method: "POST",
      body: JSON.stringify({ rowId: newRowId(), data: { [membershipKey]: id, userId: user.id, role: "owner", joinedAt: now }, permissions: [] }),
    });
  } catch (error) {
    await appwrite(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${tableId}/rows/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => undefined);
    throw error;
  }
  return communityFromRow(row);
}

export async function listCommunityMessages(sessionSecret: string, kind: "group" | "channel", communityId: string) {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const membershipTableId = kind === "group" ? groupMembersTableId : channelMembersTableId;
  const membership = await hasMembership(membershipTableId, communityId, user.id);
  if (!membership) return null;
  const { databaseId } = configuration();
  const tableId = kind === "group" ? groupMessagesTableId : channelPostsTableId;
  const idKey = kind === "group" ? "groupId" : "channelId";
  const rows = await appwrite<{ rows: CommunityMessageRow[] }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${tableId}/rows?${queries([
      { method: "equal", attribute: idKey, values: [communityId] },
      { method: "orderDesc", attribute: "createdAt" },
      { method: "limit", values: [100] },
    ])}`,
  );
  return rows.rows.filter((row) => new Date(row.expiresAt).getTime() > Date.now()).map(communityMessageFromRow).reverse();
}

export async function listCommunityMembers(
  sessionSecret: string,
  kind: "group" | "channel",
  communityId: string,
): Promise<CommunityMember[] | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const membershipTableId = kind === "group" ? groupMembersTableId : channelMembersTableId;
  const membership = await hasMembership(membershipTableId, communityId, user.id);
  if (!membership) return null;
  const { databaseId } = configuration();
  const membershipKey = kind === "group" ? "groupId" : "channelId";
  const memberships = await appwrite<{ rows: Array<{ userId: string; role: "owner" | "admin" | "member" }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${membershipTableId}/rows?${queries([
      { method: "equal", attribute: membershipKey, values: [communityId] },
      { method: "orderDesc", attribute: "joinedAt" },
      { method: "limit", values: [100] },
    ])}`,
  );
  const members = await Promise.all(memberships.rows.map(async (row) => {
    try {
      const profile = await appwrite<{ $id: string; username: string; displayName: string }>(
        `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(row.userId)}`,
      );
      return { id: profile.$id, username: profile.username, displayName: profile.displayName, role: row.role } satisfies CommunityMember;
    } catch {
      return null;
    }
  }));
  return members.filter((member): member is CommunityMember => member !== null);
}

export async function publishCommunityMessage(sessionSecret: string, kind: "group" | "channel", communityId: string, body: string, operationId: string) {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const membershipTableId = kind === "group" ? groupMembersTableId : channelMembersTableId;
  const membership = await hasMembership(membershipTableId, communityId, user.id);
  if (!membership || (kind === "channel" && !["owner", "admin"].includes(membership.role))) return null;
  const { databaseId } = configuration();
  const tableId = kind === "group" ? groupMessagesTableId : channelPostsTableId;
  const idKey = kind === "group" ? "groupId" : "channelId";
  const existing = await appwrite<{ rows: CommunityMessageRow[] }>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${tableId}/rows?${queries([
    { method: "equal", attribute: idKey, values: [communityId] },
    { method: "equal", attribute: "senderId", values: [user.id] },
    { method: "equal", attribute: "operationId", values: [operationId] },
    { method: "limit", values: [1] },
  ])}`);
  if (existing.rows[0]) return communityMessageFromRow(existing.rows[0]);
  const now = new Date();
  const row = await appwrite<CommunityMessageRow>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${tableId}/rows`, {
    method: "POST",
    body: JSON.stringify({
      rowId: newRowId(),
      data: { [idKey]: communityId, senderId: user.id, operationId, body, createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + 30 * 86400000).toISOString() },
      permissions: [],
    }),
  });
  return communityMessageFromRow(row);
}

export async function deleteCommunityMessage(
  sessionSecret: string,
  kind: "group" | "channel",
  communityId: string,
  messageId: string,
): Promise<boolean> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return false;
  const { databaseId } = configuration();
  const messageTable = kind === "group" ? "group_messages" : "channel_posts";
  const communityKey = kind === "group" ? "groupId" : "channelId";
  try {
    const row = await appwrite<{ $id: string; senderId: string; [key: string]: unknown }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messageTable}/rows/${encodeURIComponent(messageId)}`,
    );
    if (row[communityKey] !== communityId || row.senderId !== user.id) return false;
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messageTable}/rows/${encodeURIComponent(messageId)}`,
      { method: "DELETE" },
    );
    return true;
  } catch (error) {
    if ((error as AppwriteRequestError).status === 404) return false;
    throw error;
  }
}

export async function removeCommunityMember(
  sessionSecret: string,
  kind: "group" | "channel",
  communityId: string,
  memberId: string,
): Promise<boolean> {
  const user = await getUserProfile(sessionSecret);
  if (!user || user.id === memberId) return false;
  const { databaseId } = configuration();
  const communityTable = kind === "group" ? "groups" : "channels";
  const membersTable = kind === "group" ? "group_members" : "channel_members";
  const membershipKey = kind === "group" ? "groupId" : "channelId";
  try {
    const community = await appwrite<{ ownerId: string }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${communityTable}/rows/${encodeURIComponent(communityId)}`,
    );
    if (community.ownerId !== user.id) return false;
    const existing = await appwrite<{ rows: Array<{ $id: string; role?: string }> }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${membersTable}/rows?${queries([
        { method: "equal", attribute: membershipKey, values: [communityId] },
        { method: "equal", attribute: "userId", values: [memberId] },
        { method: "limit", values: [1] },
      ])}`,
    );
    if (!existing.rows.length || existing.rows[0].role === "owner") return false;
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${membersTable}/rows/${encodeURIComponent(existing.rows[0].$id)}`,
      { method: "DELETE" },
    );
    return true;
  } catch (error) {
    if ((error as AppwriteRequestError).status === 404) return false;
    throw error;
  }
}

export async function addCommunityMember(sessionSecret: string, kind: "group" | "channel", communityId: string, memberId: string) {
  const user = await getUserProfile(sessionSecret);
  if (!user || user.id === memberId) return false;
  const { databaseId } = configuration();
  const tableId = kind === "group" ? groupsTableId : channelsTableId;
  const membershipTableId = kind === "group" ? groupMembersTableId : channelMembersTableId;
  const membershipKey = kind === "group" ? "groupId" : "channelId";
  try {
    const community = await appwrite<CommunityRow>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${tableId}/rows/${encodeURIComponent(communityId)}`);
    if (community.ownerId !== user.id) return false;
    const newMember = await appwrite<{ $id: string }>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(memberId)}`);
    if (!/^\d{10}$/.test(newMember.$id)) return false;
    await appwrite(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${membershipTableId}/rows`, {
      method: "POST",
      body: JSON.stringify({ rowId: newRowId(), data: { [membershipKey]: communityId, userId: memberId, role: "member", joinedAt: new Date().toISOString() }, permissions: [] }),
    });
    return true;
  } catch (error) {
    if ((error as AppwriteRequestError).status === 409) return false;
    if ((error as AppwriteRequestError).status === 404) return false;
    throw error;
  }
}

export async function listSocialPosts(sessionSecret: string, feed: "for-you" | "following", before?: string) {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  const ownFollowing = await appwrite<{ rows: Array<{ followedId: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows?${queries([
      { method: "equal", attribute: "followerId", values: [user.id] },
      { method: "equal", attribute: "status", values: ["accepted"] },
      { method: "limit", values: [100] },
    ])}`,
  );
  const followed = ownFollowing.rows.map((row) => row.followedId);
  const params = new URLSearchParams();
  if (feed === "following") {
    const owners = [...followed, user.id];
    if (!owners.length) return [];
    params.append("queries[]", JSON.stringify({ method: "equal", attribute: "ownerId", values: owners }));
  }
  if (before) params.append("queries[]", JSON.stringify({ method: "lessThan", attribute: "createdAt", values: [before] }));
  params.append("queries[]", JSON.stringify({ method: "orderDesc", attribute: "createdAt" }));
  params.append("queries[]", JSON.stringify({ method: "limit", values: [25] }));
  const results = await appwrite<{ rows: Array<{ $id: string; ownerId: string; body: string; parentPostId?: string | null; postType?: "post" | "reply" | "repost" | "quote" | "poll"; audience?: SocialAudience | null; createdAt: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows?${params.toString()}`,
  );
  const rows = await Promise.all(results.rows.map(async (post): Promise<SocialPost | null> => {
    if (post.parentPostId && (post.postType ?? "reply") === "reply") return null;
    try {
      const [author, follow] = await Promise.all([
        appwrite<{ $id: string; username: string; displayName: string; isPrivate: boolean }>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(post.ownerId)}`),
        appwrite<{ rows: Array<{ status: "pending" | "accepted" }> }>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows?${queries([
          { method: "equal", attribute: "followerId", values: [user.id] },
          { method: "equal", attribute: "followedId", values: [post.ownerId] },
          { method: "limit", values: [1] },
        ])}`),
      ]);
      const status = follow.rows[0]?.status;
      if (post.ownerId !== user.id && (author.isPrivate || post.audience === "followers") && status !== "accepted") return null;
      let sourcePost: SocialPost["sourcePost"];
      if (post.parentPostId && (post.postType === "repost" || post.postType === "quote")) {
        const source = await appwrite<{ $id: string; ownerId: string; body: string; audience?: SocialAudience | null; createdAt: string }>(
          `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(post.parentPostId)}`,
        ).catch(() => null);
        if (source) {
          const sourceAuthor = await appwrite<{ $id: string; username: string; displayName: string; isPrivate: boolean }>(
            `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(source.ownerId)}`,
          ).catch(() => null);
          if (!sourceAuthor || await getBlockBetween(user.id, source.ownerId)) return null;
          if (source.ownerId !== user.id && (sourceAuthor.isPrivate || source.audience === "followers")) {
              const sourceFollow = await appwrite<{ rows: Array<{ status: string }> }>(
                `/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows?${queries([
                  { method: "equal", attribute: "followerId", values: [user.id] },
                  { method: "equal", attribute: "followedId", values: [source.ownerId] },
                  { method: "equal", attribute: "status", values: ["accepted"] },
                  { method: "limit", values: [1] },
                ])}`,
              );
              if (!sourceFollow.rows.length) return null;
          }
          sourcePost = {
            id: source.$id,
            ownerId: source.ownerId,
            displayName: sourceAuthor.displayName,
            username: sourceAuthor.username,
            body: source.body,
            createdAt: source.createdAt,
          };
        } else if (post.postType === "repost") {
          return null;
        }
      }
      let likeCount = 0;
      let likedByMe = false;
      let bookmarkedByMe = false;
      try {
        const [allLikes, ownLike, ownBookmark] = await Promise.all([
          appwrite<{ total: number }>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${likesTableId}/rows?${queries([
            { method: "equal", attribute: "postId", values: [post.$id] },
            { method: "limit", values: [1] },
          ])}`),
          appwrite<{ rows: Array<{ $id: string }> }>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${likesTableId}/rows?${queries([
            { method: "equal", attribute: "postId", values: [post.$id] },
            { method: "equal", attribute: "userId", values: [user.id] },
            { method: "limit", values: [1] },
          ])}`),
          appwrite<{ rows: Array<{ $id: string }> }>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${bookmarksTableId}/rows?${queries([
            { method: "equal", attribute: "postId", values: [post.$id] },
            { method: "equal", attribute: "userId", values: [user.id] },
            { method: "limit", values: [1] },
          ])}`),
        ]);
        likeCount = allLikes.total;
        likedByMe = ownLike.rows.length > 0;
        bookmarkedByMe = ownBookmark.rows.length > 0;
      } catch {
        // Fallback if social interaction tables are not yet provisioned
      }
      const poll = post.postType === "poll" ? (await getSocialPoll(sessionSecret, post.$id).catch(() => null) ?? undefined) : undefined;
      const audience = post.audience ?? "everyone";
      return { id: post.$id, ownerId: post.ownerId, username: author.username, displayName: author.displayName, body: post.body, parentPostId: post.parentPostId ?? undefined, postType: post.postType ?? "post", audience, shareable: audience === "everyone" && !author.isPrivate, poll, sourcePost, createdAt: post.createdAt, followStatus: status ?? "none", likeCount, likedByMe, bookmarkedByMe } satisfies SocialPost;
    } catch { return null; }
  }));
  return rows.filter((post): post is SocialPost => post !== null);
}

export type SearchResults = {
  users: AppUser[];
  posts: SocialPost[];
};

export type FollowRequestItem = {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
};

export type UploadedMedia = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
};

export async function createStory(
  sessionSecret: string,
  media: UploadedMedia,
  audience: "everyone" | "followers",
): Promise<Story | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  if (!/^image\/(jpeg|png|webp|gif)$|^video\/(mp4|webm)$/.test(media.mimeType)) {
    throw new AppwriteRequestError("Stories support images and videos only.", 415);
  }
  const { databaseId } = configuration();
  const now = new Date();
  const row = await appwrite<{
    $id: string;
    ownerId: string;
    mediaId: string;
    mediaName: string;
    mediaMime: string;
    audience: "everyone" | "followers";
    createdAt: string;
    expiresAt: string;
  }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${storiesTableId}/rows`,
    {
      method: "POST",
      body: JSON.stringify({
        rowId: newRowId(),
        data: {
          ownerId: user.id,
          mediaId: media.id,
          mediaName: media.name,
          mediaMime: media.mimeType,
          audience,
          createdAt: now.toISOString(),
          expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
        },
        permissions: [],
      }),
    },
  );
  return {
    id: row.$id,
    ownerId: row.ownerId,
    displayName: user.displayName,
    username: user.username,
    mediaId: row.mediaId,
    mediaName: row.mediaName,
    mediaMime: row.mediaMime,
    audience: row.audience,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
  };
}

export async function listStories(sessionSecret: string): Promise<Story[]> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return [];
  const { databaseId } = configuration();
  const result = await appwrite<{ rows: Array<{
    $id: string;
    ownerId: string;
    mediaId: string;
    mediaName: string;
    mediaMime: string;
    audience: "everyone" | "followers";
    createdAt: string;
    expiresAt: string;
  }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${storiesTableId}/rows?${queries([
      { method: "orderDesc", attribute: "createdAt" },
      { method: "limit", values: [100] },
    ])}`,
  );
  const stories = await Promise.all(result.rows.map(async (row): Promise<Story | null> => {
    if (new Date(row.expiresAt).getTime() <= Date.now()) return null;
    try {
      const [owner, follow, block] = await Promise.all([
        appwrite<{ $id: string; username: string; displayName: string; isPrivate: boolean }>(
          `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(row.ownerId)}`,
        ),
        appwrite<{ rows: Array<{ status: string }> }>(
          `/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows?${queries([
            { method: "equal", attribute: "followerId", values: [user.id] },
            { method: "equal", attribute: "followedId", values: [row.ownerId] },
            { method: "limit", values: [1] },
          ])}`,
        ),
        getBlockBetween(user.id, row.ownerId),
      ]);
      const accepted = follow.rows[0]?.status === "accepted";
      if (block) return null;
      if (row.ownerId !== user.id) {
        if (owner.isPrivate && !accepted) return null;
        if (row.audience === "followers" && !accepted) return null;
      }
      return {
        id: row.$id,
        ownerId: row.ownerId,
        displayName: owner.displayName,
        username: owner.username,
        mediaId: row.mediaId,
        mediaName: row.mediaName,
        mediaMime: row.mediaMime,
        audience: row.audience,
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
      };
    } catch {
      return null;
    }
  }));
  return stories.filter((story): story is Story => story !== null);
}

export async function deleteStory(sessionSecret: string, storyId: string): Promise<boolean> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return false;
  const { databaseId } = configuration();
  try {
    const row = await appwrite<{ $id: string; ownerId: string; mediaId: string }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${storiesTableId}/rows/${encodeURIComponent(storyId)}`,
    );
    if (row.ownerId !== user.id) return false;
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${storiesTableId}/rows/${encodeURIComponent(storyId)}`,
      { method: "DELETE" },
    );
    await deleteMediaFile(row.mediaId).catch(() => undefined);
    return true;
  } catch (error) {
    if ((error as AppwriteRequestError).status === 404) return false;
    throw error;
  }
}

export async function uploadMediaFile(sessionSecret: string, file: File): Promise<UploadedMedia | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  if (!ALLOWED_MEDIA_MIME_TYPES.has(file.type)) {
    throw new AppwriteRequestError("Unsupported file type.", 415);
  }
  if (file.size <= 0 || file.size > MAX_MEDIA_BYTES) {
    throw new AppwriteRequestError("File must be between 1 byte and 10 MB.", 413);
  }
  const { endpoint, projectId, apiKey } = configuration();
  const form = new FormData();
  form.append("fileId", newRowId());
  form.append("file", file, file.name);
  const response = await fetch(`${endpoint}/storage/buckets/${encodeURIComponent(mediaBucketId)}/files`, {
    method: "POST",
    headers: {
      "X-Appwrite-Project": projectId,
      "X-Appwrite-Key": apiKey,
    },
    body: form,
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AppwriteRequestError(data.message || "Media upload failed.", response.status);
  }
  return {
    id: data.$id,
    name: data.name,
    mimeType: data.mimeType,
    size: data.sizeOriginal,
  };
}

export async function getMediaFileResponse(sessionSecret: string, fileId: string): Promise<Response | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { endpoint, projectId, apiKey, databaseId } = configuration();
  const messageResult = await appwrite<{ rows: MessageRow[] }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${messagesTableId}/rows?${queries([
      { method: "equal", attribute: "mediaId", values: [fileId] },
      { method: "limit", values: [1] },
    ])}`,
  );
  const message = messageResult.rows[0];
  if (message) {
    if ((message.senderId !== user.id && message.recipientId !== user.id)) return null;
    if (new Date(message.expiresAt).getTime() <= Date.now()) return null;
  } else {
    const storyResult = await appwrite<{ rows: Array<{
      $id: string;
      ownerId: string;
      audience: "everyone" | "followers";
      expiresAt: string;
    }> }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${storiesTableId}/rows?${queries([
        { method: "equal", attribute: "mediaId", values: [fileId] },
        { method: "limit", values: [1] },
      ])}`,
    );
    const story = storyResult.rows[0];
    if (!story || new Date(story.expiresAt).getTime() <= Date.now()) return null;
    if (story.ownerId !== user.id) {
      if (await getBlockBetween(user.id, story.ownerId)) return null;
      const owner = await appwrite<{ isPrivate: boolean }>(
        `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(story.ownerId)}`,
      ).catch(() => null);
      if (!owner) return null;
      if (story.audience === "followers" || owner.isPrivate) {
        const follow = await appwrite<{ rows: Array<{ status: string }> }>(
          `/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows?${queries([
            { method: "equal", attribute: "followerId", values: [user.id] },
            { method: "equal", attribute: "followedId", values: [story.ownerId] },
            { method: "equal", attribute: "status", values: ["accepted"] },
            { method: "limit", values: [1] },
          ])}`,
        );
        if (!follow.rows.length) return null;
      }
    }
  }
  const response = await fetch(
    `${endpoint}/storage/buckets/${encodeURIComponent(mediaBucketId)}/files/${encodeURIComponent(fileId)}/view`,
    {
      method: "GET",
      headers: {
        "X-Appwrite-Project": projectId,
        "X-Appwrite-Key": apiKey,
      },
      cache: "no-store",
    },
  );
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new AppwriteRequestError("Media could not be loaded.", response.status);
  }
  return response;
}

async function deleteMediaFile(fileId: string): Promise<void> {
  const { endpoint, projectId, apiKey } = configuration();
  const response = await fetch(
    `${endpoint}/storage/buckets/${encodeURIComponent(mediaBucketId)}/files/${encodeURIComponent(fileId)}`,
    {
      method: "DELETE",
      headers: {
        "X-Appwrite-Project": projectId,
        "X-Appwrite-Key": apiKey,
      },
      cache: "no-store",
    },
  );
  if (!response.ok && response.status !== 404) {
    throw new AppwriteRequestError("Media could not be deleted.", response.status);
  }
}

export async function togglePostLike(
  sessionSecret: string,
  postId: string,
): Promise<{ liked: boolean; likeCount: number } | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  const post = await appwrite<{ ownerId: string; audience?: SocialAudience | null }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(postId)}`,
  ).catch((error) => {
    if ((error as AppwriteRequestError).status === 404) return null;
    throw error;
  });
  if (!post || !(await canViewSocialPost(user.id, post))) return null;
  const existing = await appwrite<{ rows: Array<{ $id: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${likesTableId}/rows?${queries([
      { method: "equal", attribute: "postId", values: [postId] },
      { method: "equal", attribute: "userId", values: [user.id] },
      { method: "limit", values: [1] },
    ])}`,
  );
  let liked = false;
  if (existing.rows.length) {
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${likesTableId}/rows/${encodeURIComponent(existing.rows[0].$id)}`,
      { method: "DELETE" },
    );
    liked = false;
  } else {
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${likesTableId}/rows`,
      {
        method: "POST",
        body: JSON.stringify({
          rowId: newRowId(),
          data: { postId, userId: user.id, createdAt: new Date().toISOString() },
          permissions: [],
        }),
      },
    );
    liked = true;
  }
  const countResult = await appwrite<{ total: number }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${likesTableId}/rows?${queries([
      { method: "equal", attribute: "postId", values: [postId] },
      { method: "limit", values: [1] },
    ])}`,
  );
  return { liked, likeCount: countResult.total };
}

export async function toggleSocialBookmark(
  sessionSecret: string,
  postId: string,
): Promise<{ bookmarked: boolean } | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  const post = await appwrite<{ ownerId: string; audience?: SocialAudience | null }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(postId)}`,
  ).catch((error) => {
    if ((error as AppwriteRequestError).status === 404) return null;
    throw error;
  });
  if (!post || !(await canViewSocialPost(user.id, post))) return null;
  const existing = await appwrite<{ rows: Array<{ $id: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${bookmarksTableId}/rows?${queries([
      { method: "equal", attribute: "postId", values: [postId] },
      { method: "equal", attribute: "userId", values: [user.id] },
      { method: "limit", values: [1] },
    ])}`,
  );
  if (existing.rows[0]) {
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${bookmarksTableId}/rows/${encodeURIComponent(existing.rows[0].$id)}`,
      { method: "DELETE" },
    );
    return { bookmarked: false };
  }
  await appwrite(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${bookmarksTableId}/rows`,
    {
      method: "POST",
      body: JSON.stringify({
        rowId: newRowId(),
        data: { postId, userId: user.id, createdAt: new Date().toISOString() },
        permissions: [],
      }),
    },
  );
  return { bookmarked: true };
}

export async function reportSocialPost(
  sessionSecret: string,
  postId: string,
  reason: "spam" | "harassment" | "misinformation" | "nudity" | "violence" | "other",
  details: string,
): Promise<boolean | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  const post = await appwrite<{ $id: string; ownerId: string; audience?: SocialAudience | null }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(postId)}`,
  ).catch(() => null);
  if (!post || post.ownerId === user.id || !(await canViewSocialPost(user.id, post))) return null;
  const existing = await appwrite<{ rows: Array<{ $id: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${socialReportsTableId}/rows?${queries([
      { method: "equal", attribute: "postId", values: [postId] },
      { method: "equal", attribute: "reporterId", values: [user.id] },
      { method: "limit", values: [1] },
    ])}`,
  );
  if (existing.rows[0]) return true;
  try {
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${socialReportsTableId}/rows`,
      {
        method: "POST",
        body: JSON.stringify({
          rowId: newRowId(),
          data: {
            postId,
            reporterId: user.id,
            reason,
            details,
            status: "open",
            createdAt: new Date().toISOString(),
          },
          permissions: [],
        }),
      },
    );
    return true;
  } catch (error) {
    if ((error as AppwriteRequestError).status === 409) return true;
    throw error;
  }
}

export async function getSocialPoll(
  sessionSecret: string,
  postId: string,
): Promise<NonNullable<SocialPost["poll"]> | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  const pollResult = await appwrite<{ rows: Array<{ $id: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${pollsTableId}/rows?${queries([
      { method: "equal", attribute: "postId", values: [postId] },
      { method: "limit", values: [1] },
    ])}`,
  );
  const poll = pollResult.rows[0];
  if (!poll) return null;
  const post = await appwrite<{ ownerId: string; audience?: SocialAudience | null }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(postId)}`,
  ).catch(() => null);
  if (!post || !(await canViewSocialPost(user.id, post))) return null;
  const [optionResult, ownVote, allVotes] = await Promise.all([
    appwrite<{ rows: Array<{ optionIndex: number; text: string }> }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${pollOptionsTableId}/rows?${queries([
        { method: "equal", attribute: "pollId", values: [poll.$id] },
        { method: "orderAsc", attribute: "optionIndex" },
        { method: "limit", values: [10] },
      ])}`,
    ),
    appwrite<{ rows: Array<{ optionIndex: number }> }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${pollVotesTableId}/rows?${queries([
        { method: "equal", attribute: "pollId", values: [poll.$id] },
        { method: "equal", attribute: "userId", values: [user.id] },
        { method: "limit", values: [1] },
      ])}`,
    ),
    appwrite<{ rows: Array<{ optionIndex: number }> }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${pollVotesTableId}/rows?${queries([
        { method: "equal", attribute: "pollId", values: [poll.$id] },
        { method: "limit", values: [1000] },
      ])}`,
    ),
  ]);
  const counts = new Map<number, number>();
  for (const vote of allVotes.rows) counts.set(vote.optionIndex, (counts.get(vote.optionIndex) ?? 0) + 1);
  return {
    id: poll.$id,
    options: optionResult.rows.map((option) => ({
      index: option.optionIndex,
      text: option.text,
      votes: counts.get(option.optionIndex) ?? 0,
    })),
    votedOptionIndex: ownVote.rows[0]?.optionIndex,
  };
}

export async function voteOnSocialPoll(
  sessionSecret: string,
  pollId: string,
  optionIndex: number,
): Promise<NonNullable<SocialPost["poll"]> | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  const poll = await appwrite<{ $id: string; postId: string }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${pollsTableId}/rows/${encodeURIComponent(pollId)}`,
  ).catch(() => null);
  if (!poll) return null;
  const post = await appwrite<{ ownerId: string; audience?: SocialAudience | null }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(poll.postId)}`,
  ).catch(() => null);
  if (!post || !(await canViewSocialPost(user.id, post))) return null;
  const option = await appwrite<{ rows: Array<{ $id: string; optionIndex: number }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${pollOptionsTableId}/rows?${queries([
      { method: "equal", attribute: "pollId", values: [pollId] },
      { method: "equal", attribute: "optionIndex", values: [optionIndex] },
      { method: "limit", values: [1] },
    ])}`,
  );
  if (!option.rows[0]) return null;
  const existing = await appwrite<{ rows: Array<{ $id: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${pollVotesTableId}/rows?${queries([
      { method: "equal", attribute: "pollId", values: [pollId] },
      { method: "equal", attribute: "userId", values: [user.id] },
      { method: "limit", values: [1] },
    ])}`,
  );
  if (!existing.rows[0]) {
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${pollVotesTableId}/rows`,
      {
        method: "POST",
        body: JSON.stringify({
          rowId: newRowId(),
          data: { pollId, optionIndex, userId: user.id, createdAt: new Date().toISOString() },
          permissions: [],
        }),
      },
    ).catch(async (error) => {
      if ((error as AppwriteRequestError).status !== 409) throw error;
    });
  }
  return getSocialPoll(sessionSecret, poll.postId);
}

export async function listBookmarkedPosts(sessionSecret: string): Promise<SocialPost[] | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  const bookmarks = await appwrite<{ rows: Array<{ postId: string; createdAt: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${bookmarksTableId}/rows?${queries([
      { method: "equal", attribute: "userId", values: [user.id] },
      { method: "orderDesc", attribute: "createdAt" },
      { method: "limit", values: [100] },
    ])}`,
  );
  if (!bookmarks.rows.length) return [];
  const feed = await listSocialPosts(sessionSecret, "for-you");
  if (!feed) return null;
  const bookmarkedIds = new Set(bookmarks.rows.map((row) => row.postId));
  return feed.filter((post) => bookmarkedIds.has(post.id));
}

export async function listProfilePosts(sessionSecret: string): Promise<SocialPost[] | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const feed = await listSocialPosts(sessionSecret, "for-you");
  if (!feed) return null;
  return feed.filter((post) => post.ownerId === user.id);
}

export async function unfollowUser(sessionSecret: string, targetUserId: string): Promise<{ status: "none" } | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user || user.id === targetUserId) return null;
  const { databaseId } = configuration();
  const existing = await appwrite<{ rows: Array<{ $id: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows?${queries([
      { method: "equal", attribute: "followerId", values: [user.id] },
      { method: "equal", attribute: "followedId", values: [targetUserId] },
      { method: "limit", values: [1] },
    ])}`,
  );
  if (existing.rows.length) {
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows/${encodeURIComponent(existing.rows[0].$id)}`,
      { method: "DELETE" },
    );
  }
  return { status: "none" };
}

export async function listFollowRequests(sessionSecret: string): Promise<FollowRequestItem[] | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  const result = await appwrite<{ rows: Array<{ $id: string; followerId: string; createdAt: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows?${queries([
      { method: "equal", attribute: "followedId", values: [user.id] },
      { method: "equal", attribute: "status", values: ["pending"] },
      { method: "orderDesc", attribute: "createdAt" },
      { method: "limit", values: [50] },
    ])}`,
  );
  if (!result.rows.length) return [];
  return Promise.all(
    result.rows.map(async (row) => {
      try {
        const requester = await appwrite<{ $id: string; username: string; displayName: string }>(
          `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(row.followerId)}`,
        );
        return {
          id: requester.$id,
          username: requester.username,
          displayName: requester.displayName,
          createdAt: row.createdAt,
        };
      } catch {
        return {
          id: row.followerId,
          username: "unknown",
          displayName: "Unavailable account",
          createdAt: row.createdAt,
        };
      }
    }),
  );
}

export async function respondFollowRequest(
  sessionSecret: string,
  followerId: string,
  accept: boolean,
): Promise<{ status: "accepted" | "declined" } | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user || user.id === followerId) return null;
  const { databaseId } = configuration();
  const existing = await appwrite<{ rows: Array<{ $id: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows?${queries([
      { method: "equal", attribute: "followerId", values: [followerId] },
      { method: "equal", attribute: "followedId", values: [user.id] },
      { method: "equal", attribute: "status", values: ["pending"] },
      { method: "limit", values: [1] },
    ])}`,
  );
  if (!existing.rows.length) return null;
  const rowId = existing.rows[0].$id;
  if (accept) {
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows/${encodeURIComponent(rowId)}`,
      { method: "PATCH", body: JSON.stringify({ data: { status: "accepted" } }) },
    );
    return { status: "accepted" };
  }
  await appwrite(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows/${encodeURIComponent(rowId)}`,
    { method: "DELETE" },
  );
  return { status: "declined" };
}

export async function searchPlatform(sessionSecret: string, rawQuery: string): Promise<SearchResults | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const q = rawQuery.trim();
  if (!q) return { users: [], posts: [] };
  const { databaseId } = configuration();
  const users: AppUser[] = [];
  if (/^\d{10}$/.test(q)) {
    const found = await findChatRecipient(sessionSecret, q);
    if (found) users.push(found);
  } else if (q.length >= 2) {
    const normalized = q.replace(/^[@#]/, "").toLowerCase();
    const userResult = await appwrite<{ rows: Array<{ $id: string; username: string; displayName: string; bio?: string | null; isPrivate: boolean }> }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows?${queries([
        { method: "equal", attribute: "isPrivate", values: [false] },
        { method: "limit", values: [50] },
      ])}`,
    );
    for (const row of userResult.rows) {
      if (row.$id === user.id) continue;
      if (row.username.toLowerCase().includes(normalized) || row.displayName.toLowerCase().includes(normalized)) {
        const block = await getBlockBetween(user.id, row.$id);
        if (!block) users.push(appUserFromRow(row));
      }
      if (users.length >= 15) break;
    }
  }
  const posts = (await listSocialPosts(sessionSecret, "for-you")) ?? [];
  const lower = q.toLowerCase();
  const normalizedTopic = lower.startsWith("#") ? lower.slice(1) : lower.startsWith("@") ? lower.slice(1) : null;
  const matchedPosts = posts.filter(
    (p) => {
      const body = p.body.toLowerCase();
      if (normalizedTopic) {
        if (lower.startsWith("#")) return extractSocialHashtags(p.body).includes(normalizedTopic);
        return extractSocialMentions(p.body).includes(normalizedTopic);
      }
      return body.includes(lower) || p.username.toLowerCase().includes(lower) || p.displayName.toLowerCase().includes(lower);
    },
  ).slice(0, 20);
  return { users, posts: matchedPosts };
}

export async function deleteSocialPost(sessionSecret: string, postId: string): Promise<boolean | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  try {
    const row = await appwrite<{ $id: string; ownerId: string }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(postId)}`,
    );
    if (row.ownerId !== user.id) return null;
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(postId)}`,
      { method: "DELETE" },
    );
    return true;
  } catch (error) {
    if ((error as AppwriteRequestError).status === 404) return null;
    throw error;
  }
}

export async function editSocialPost(
  sessionSecret: string,
  postId: string,
  body: string,
): Promise<SocialPost | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  try {
    const row = await appwrite<{
      $id: string;
      ownerId: string;
      body: string;
      parentPostId?: string | null;
      postType?: "post" | "reply" | "repost" | "quote" | "poll";
      createdAt: string;
    }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(postId)}`,
    );
    if (row.ownerId !== user.id) return null;
    if (row.postType === "repost" || row.postType === "reply" || row.postType === "poll") return null;
    const updated = await appwrite<{
      $id: string;
      ownerId: string;
      body: string;
      parentPostId?: string | null;
      postType?: "post" | "reply" | "repost" | "quote" | "poll";
      createdAt: string;
    }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(postId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ data: { body } }),
      },
    );
    return {
      id: updated.$id,
      ownerId: updated.ownerId,
      username: user.username,
      displayName: user.displayName,
      body: updated.body,
      parentPostId: updated.parentPostId ?? undefined,
      postType: updated.postType ?? "post",
      createdAt: updated.createdAt,
      followStatus: "none",
    };
  } catch (error) {
    if ((error as AppwriteRequestError).status === 404) return null;
    throw error;
  }
}

export async function shareSocialPost(
  sessionSecret: string,
  postId: string,
  targetKind: "chat" | "group",
  targetId: string,
): Promise<{ targetKind: "chat" | "group"; targetId: string; operationId: string } | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  const post = await appwrite<{ $id: string; ownerId: string; body: string; parentPostId?: string | null; audience?: SocialAudience | null }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(postId)}`,
  ).catch(() => null);
  if (!post || !(await canViewSocialPost(user.id, post))) return null;
  const author = await appwrite<{ $id: string; username: string; displayName: string; isPrivate: boolean }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(post.ownerId)}`,
  ).catch(() => null);
  if (!author) return null;
  const snippet = post.body.length > 3000 ? `${post.body.slice(0, 2997)}...` : post.body;
  const body = `Shared post by @${author.username}:\n${snippet}\nPost: ${postId}`;
  const operationId = randomUUID();
  if (targetKind === "chat") {
    if (!/^\d{10}$/.test(targetId)) return null;
    const sent = await sendChatMessage(sessionSecret, targetId, body, operationId);
    return sent ? { targetKind, targetId, operationId } : null;
  }
  if (!/^\d{10}$/.test(targetId)) return null;
  const sent = await publishCommunityMessage(sessionSecret, "group", targetId, body, operationId);
  return sent ? { targetKind, targetId, operationId } : null;
}

export async function createSocialPost(
  sessionSecret: string,
  body: string,
  parentPostId?: string,
  postType: "post" | "reply" | "repost" | "quote" | "poll" = "post",
  pollOptions?: string[],
  audience: SocialAudience = "everyone",
) {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  if (parentPostId) {
    if (!/^\d{10}$/.test(parentPostId)) return null;
    const parent = await appwrite<{ $id: string; ownerId: string; audience?: SocialAudience | null }>(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(parentPostId)}`,
    ).catch(() => null);
    if (!parent || !(await canViewSocialPost(user.id, parent))) return null;
    if (postType === "repost") {
      const existing = await appwrite<{ rows: Array<{ $id: string }> }>(
        `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows?${queries([
          { method: "equal", attribute: "ownerId", values: [user.id] },
          { method: "equal", attribute: "parentPostId", values: [parentPostId] },
          { method: "equal", attribute: "postType", values: ["repost"] },
          { method: "limit", values: [1] },
        ])}`,
      );
      if (existing.rows[0]) {
        const row = await appwrite<{ $id: string; ownerId: string; body: string; parentPostId?: string | null; postType?: "post" | "reply" | "repost" | "quote" | "poll"; createdAt: string }>(
          `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(existing.rows[0].$id)}`,
        );
        return { id: row.$id, ownerId: user.id, username: user.username, displayName: user.displayName, body: row.body, parentPostId: row.parentPostId ?? undefined, postType: "repost", createdAt: row.createdAt, followStatus: "none" } satisfies SocialPost;
      }
    }
  }
  if (postType === "repost" && body.trim()) return null;
  if (postType === "quote" && (!parentPostId || !body.trim())) return null;
  if (postType === "poll") {
    if (!pollOptions || pollOptions.length < 2 || pollOptions.length > 6) return null;
    const cleaned = pollOptions.map((option) => option.trim()).filter(Boolean);
    if (cleaned.length !== pollOptions.length || cleaned.some((option) => option.length > 80)) return null;
  }
  const row = await appwrite<{ $id: string; ownerId: string; body: string; parentPostId?: string | null; postType?: "post" | "reply" | "repost" | "quote" | "poll"; createdAt: string }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows`,
    {
      method: "POST",
      body: JSON.stringify({
        rowId: newRowId(),
        data: {
          ownerId: user.id,
          body,
          parentPostId: parentPostId ?? null,
          postType,
          audience,
          createdAt: new Date().toISOString(),
        },
        permissions: [],
      }),
    },
  );
  if (postType === "poll" && pollOptions) {
    const pollId = newRowId();
    await appwrite(
      `/tablesdb/${encodeURIComponent(databaseId)}/tables/${pollsTableId}/rows`,
      {
        method: "POST",
        body: JSON.stringify({
          rowId: pollId,
          data: { postId: row.$id, createdAt: new Date().toISOString() },
          permissions: [],
        }),
      },
    );
    await Promise.all(pollOptions.map((option, index) =>
      appwrite(
        `/tablesdb/${encodeURIComponent(databaseId)}/tables/${pollOptionsTableId}/rows`,
        {
          method: "POST",
          body: JSON.stringify({
            rowId: newRowId(),
            data: { pollId, optionIndex: index, text: option.trim() },
            permissions: [],
          }),
        },
      ),
    ));
  }
  return { id: row.$id, ownerId: user.id, username: user.username, displayName: user.displayName, body: row.body, parentPostId: row.parentPostId ?? undefined, postType: row.postType ?? "post", audience, shareable: audience === "everyone" && !user.isPrivate, createdAt: row.createdAt, followStatus: "none" } satisfies SocialPost;
}

export async function listSocialReplies(sessionSecret: string, parentPostId: string): Promise<SocialPost[] | null> {
  const user = await getUserProfile(sessionSecret);
  if (!user) return null;
  const { databaseId } = configuration();
  const parent = await appwrite<{ $id: string; ownerId: string; audience?: SocialAudience | null }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows/${encodeURIComponent(parentPostId)}`,
  ).catch(() => null);
  if (!parent || !(await canViewSocialPost(user.id, parent))) return null;
  const result = await appwrite<{ rows: Array<{ $id: string; ownerId: string; body: string; parentPostId: string; postType: "reply"; createdAt: string }> }>(
    `/tablesdb/${encodeURIComponent(databaseId)}/tables/${postsTableId}/rows?${queries([
      { method: "equal", attribute: "parentPostId", values: [parentPostId] },
      { method: "orderDesc", attribute: "createdAt" },
      { method: "limit", values: [50] },
    ])}`,
  );
  const replies = await Promise.all(result.rows.map(async (row): Promise<SocialPost | null> => {
    try {
      const [author, follow] = await Promise.all([
        appwrite<{ username: string; displayName: string }>(
          `/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(row.ownerId)}`,
        ),
        appwrite<{ rows: Array<{ status: "pending" | "accepted" }> }>(
          `/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows?${queries([
            { method: "equal", attribute: "followerId", values: [user.id] },
            { method: "equal", attribute: "followedId", values: [row.ownerId] },
            { method: "limit", values: [1] },
          ])}`,
        ),
      ]);
      return {
        id: row.$id,
        ownerId: row.ownerId,
        username: author.username,
        displayName: author.displayName,
        body: row.body,
        parentPostId: row.parentPostId,
        postType: "reply",
        createdAt: row.createdAt,
        followStatus: follow.rows[0]?.status ?? "none",
      };
    } catch {
      return null;
    }
  }));
  return replies.filter((reply): reply is SocialPost => reply !== null).reverse();
}

export async function followAccount(sessionSecret: string, followedId: string) {
  const user = await getUserProfile(sessionSecret);
  if (!user || user.id === followedId) return null;
  const { databaseId } = configuration();
  const target = await appwrite<{ $id: string; isPrivate: boolean }>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${usersTableId}/rows/${encodeURIComponent(followedId)}`).catch(() => null);
  if (!target) return null;
  const existing = await appwrite<{ rows: Array<{ $id: string; status: string }> }>(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows?${queries([
    { method: "equal", attribute: "followerId", values: [user.id] },
    { method: "equal", attribute: "followedId", values: [followedId] },
    { method: "limit", values: [1] },
  ])}`);
  if (existing.rows[0]) return existing.rows[0].status;
  const status = target.isPrivate ? "pending" : "accepted";
  await appwrite(`/tablesdb/${encodeURIComponent(databaseId)}/tables/${followsTableId}/rows`, {
    method: "POST", body: JSON.stringify({ rowId: newRowId(), data: { followerId: user.id, followedId, status, createdAt: new Date().toISOString() }, permissions: [] }),
  }).catch(async (error) => {
    if ((error as AppwriteRequestError).status !== 409) throw error;
  });
  return status;
}


