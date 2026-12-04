const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT?.replace(/\/$/, "");
const projectId = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const apiKey = process.env.APPWRITE_API_KEY;
const databaseId = process.env.APPWRITE_DATABASE_ID;
const tableId = "app_users";

if (!endpoint || !projectId || !apiKey || !databaseId) {
  throw new Error("Set the Appwrite endpoint, project ID, server API key, and database ID in .env.local.");
}

async function request(path, method = "GET", body) {
  const response = await fetch(`${endpoint}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Appwrite-Project": projectId,
      "X-Appwrite-Key": apiKey,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || `Appwrite responded with ${response.status}.`);
    error.status = response.status;
    error.type = data.type;
    throw error;
  }
  return data;
}

const base = `/tablesdb/${encodeURIComponent(databaseId)}/tables/${tableId}`;

async function getOrCreate(path, createPath, body) {
  try {
    return await request(path);
  } catch (error) {
    if (error.status !== 404) throw error;
    try {
      return await request(createPath, "POST", body);
    } catch (createError) {
      if (createError.status !== 409) throw createError;
      return request(path);
    }
  }
}

async function waitFor(path, label) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const resource = await request(path);
    if (resource.status === "available") return;
    if (resource.status === "failed") throw new Error(`${label} could not be created in Appwrite.`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`${label} is still processing. Run db:setup again after it finishes.`);
}

try {
  await request(`/tablesdb/${encodeURIComponent(databaseId)}`);
} catch (error) {
  if (error.status === 404) throw new Error(`Appwrite database "${databaseId}" was not found. Create the database first.`);
  throw error;
}

const table = await getOrCreate(`${base}`, `/tablesdb/${encodeURIComponent(databaseId)}/tables`, {
  tableId,
  name: "Application users",
  permissions: [],
  rowSecurity: true,
});
if (table.rowSecurity !== true || (Array.isArray(table.permissions) && table.permissions.length > 0)) {
  throw new Error(`The existing ${tableId} table is not private. Review its permissions manually before using it.`);
}

const columns = [
  { key: "authUserId", type: "string", size: 36, required: true },
  { key: "username", type: "string", size: 24, required: true },
  { key: "displayName", type: "string", size: 80, required: true },
  { key: "bio", type: "text", required: false },
  { key: "isPrivate", type: "boolean", required: true },
];

for (const column of columns) {
  const path = `${base}/columns/${column.key}`;
  const createPath = `${base}/columns/${column.type}`;
  try {
    await request(path);
  } catch (error) {
    if (error.status !== 404) throw error;
    try {
      const definition = Object.fromEntries(Object.entries(column).filter(([name]) => name !== "type"));
      await request(createPath, "POST", definition);
    } catch (createError) {
      if (createError.status !== 409) throw createError;
    }
  }
  await waitFor(path, `Column ${column.key}`);
}

for (const [key, attribute] of [["auth_user_id_unique", "authUserId"], ["username_unique", "username"]]) {
  const path = `${base}/indexes/${key}`;
  try {
    await request(path);
  } catch (error) {
    if (error.status !== 404) throw error;
    try {
      await request(`${base}/indexes`, "POST", { key, type: "unique", columns: [attribute] });
    } catch (createError) {
      if (createError.status !== 409) throw createError;
    }
  }
  await waitFor(path, `Unique index ${key}`);
}

async function ensurePrivateTable(id, name, definitions, indexes) {
  const tablePath = `/tablesdb/${encodeURIComponent(databaseId)}/tables/${id}`;
  const resource = await getOrCreate(
    tablePath,
    `/tablesdb/${encodeURIComponent(databaseId)}/tables`,
    { tableId: id, name, permissions: [], rowSecurity: true },
  );
  if (resource.rowSecurity !== true || (Array.isArray(resource.permissions) && resource.permissions.length > 0)) {
    throw new Error(`The existing ${id} table is not private. Review its permissions manually before using it.`);
  }
  for (const column of definitions) {
    const path = `${tablePath}/columns/${column.key}`;
    try {
      await request(path);
    } catch (error) {
      if (error.status !== 404) throw error;
      try {
        const definition = Object.fromEntries(Object.entries(column).filter(([field]) => field !== "type"));
        await request(`${tablePath}/columns/${column.type}`, "POST", definition);
      } catch (createError) {
        if (createError.status !== 409) throw createError;
      }
    }
    await waitFor(path, `Column ${id}.${column.key}`);
  }
  for (const [key, type, attributes] of indexes) {
    const path = `${tablePath}/indexes/${key}`;
    try {
      await request(path);
    } catch (error) {
      if (error.status !== 404) throw error;
      try {
        await request(`${tablePath}/indexes`, "POST", { key, type, columns: attributes });
      } catch (createError) {
        if (createError.status !== 409) throw createError;
      }
    }
    await waitFor(path, `Index ${id}.${key}`);
  }
}

await ensurePrivateTable("messages", "Private messages", [
  { key: "chatId", type: "string", size: 21, required: true },
  { key: "operationId", type: "string", size: 36, required: true },
  { key: "senderId", type: "string", size: 10, required: true },
  { key: "recipientId", type: "string", size: 10, required: true },
  { key: "body", type: "string", size: 4000, required: true },
  { key: "mediaId", type: "string", size: 64, required: false },
  { key: "mediaName", type: "string", size: 255, required: false },
  { key: "mediaMime", type: "string", size: 255, required: false },
  { key: "mediaSize", type: "integer", required: false },
  { key: "createdAt", type: "datetime", required: true },
  { key: "expiresAt", type: "datetime", required: true },
], [
  ["chat_id_lookup", "key", ["chatId"]],
  ["chat_created", "key", ["chatId", "createdAt"]],
  ["sender_created", "key", ["senderId", "createdAt"]],
  ["recipient_created", "key", ["recipientId", "createdAt"]],
  ["media_lookup", "key", ["mediaId"]],
  ["sender_operation_unique", "unique", ["chatId", "senderId", "operationId"]],
]);

await ensurePrivateTable("blocks", "Private blocks", [
  { key: "blockerId", type: "string", size: 10, required: true },
  { key: "blockedId", type: "string", size: 10, required: true },
  { key: "createdAt", type: "datetime", required: true },
], [
  ["block_pair_unique", "unique", ["blockerId", "blockedId"]],
  ["blocker_lookup", "key", ["blockerId"]],
  ["blocked_lookup", "key", ["blockedId"]],
]);

await ensurePrivateTable("groups", "Groups", [
  { key: "ownerId", type: "string", size: 10, required: true },
  { key: "name", type: "string", size: 80, required: true },
  { key: "description", type: "string", size: 500, required: true },
  { key: "createdAt", type: "datetime", required: true },
], [["owner_lookup", "key", ["ownerId"]]]);

await ensurePrivateTable("group_members", "Group memberships", [
  { key: "groupId", type: "string", size: 20, required: true },
  { key: "userId", type: "string", size: 10, required: true },
  { key: "role", type: "string", size: 6, required: true },
  { key: "joinedAt", type: "datetime", required: true },
], [
  ["group_user_unique", "unique", ["groupId", "userId"]],
  ["member_groups_lookup", "key", ["userId"]],
  ["group_members_lookup", "key", ["groupId"]],
]);

await ensurePrivateTable("group_messages", "Group messages", [
  { key: "groupId", type: "string", size: 20, required: true },
  { key: "senderId", type: "string", size: 10, required: true },
  { key: "operationId", type: "string", size: 36, required: true },
  { key: "body", type: "string", size: 4000, required: true },
  { key: "createdAt", type: "datetime", required: true },
  { key: "expiresAt", type: "datetime", required: true },
], [
  ["group_created", "key", ["groupId", "createdAt"]],
  ["group_sender_operation_unique", "unique", ["groupId", "senderId", "operationId"]],
]);

await ensurePrivateTable("channels", "Channels", [
  { key: "ownerId", type: "string", size: 10, required: true },
  { key: "name", type: "string", size: 80, required: true },
  { key: "description", type: "string", size: 500, required: true },
  { key: "createdAt", type: "datetime", required: true },
], [["channel_owner_lookup", "key", ["ownerId"]]]);

await ensurePrivateTable("channel_members", "Channel memberships", [
  { key: "channelId", type: "string", size: 20, required: true },
  { key: "userId", type: "string", size: 10, required: true },
  { key: "role", type: "string", size: 6, required: true },
  { key: "joinedAt", type: "datetime", required: true },
], [
  ["channel_user_unique", "unique", ["channelId", "userId"]],
  ["member_channels_lookup", "key", ["userId"]],
  ["channel_members_lookup", "key", ["channelId"]],
]);

await ensurePrivateTable("channel_posts", "Channel posts", [
  { key: "channelId", type: "string", size: 20, required: true },
  { key: "senderId", type: "string", size: 10, required: true },
  { key: "operationId", type: "string", size: 36, required: true },
  { key: "body", type: "string", size: 4000, required: true },
  { key: "createdAt", type: "datetime", required: true },
  { key: "expiresAt", type: "datetime", required: true },
], [
  ["channel_created", "key", ["channelId", "createdAt"]],
  ["channel_sender_operation_unique", "unique", ["channelId", "senderId", "operationId"]],
]);

await ensurePrivateTable("posts", "Social posts", [
  { key: "ownerId", type: "string", size: 10, required: true },
  { key: "body", type: "string", size: 4000, required: true },
  { key: "parentPostId", type: "string", size: 10, required: false },
  { key: "postType", type: "string", size: 10, required: true },
  { key: "createdAt", type: "datetime", required: true },
], [
  ["posts_owner_created", "key", ["ownerId", "createdAt"]],
  ["posts_created", "key", ["createdAt"]],
  ["posts_parent_created", "key", ["parentPostId", "createdAt"]],
]);

await ensurePrivateTable("stories", "24-hour stories", [
  { key: "ownerId", type: "string", size: 10, required: true },
  { key: "mediaId", type: "string", size: 64, required: true },
  { key: "mediaName", type: "string", size: 255, required: true },
  { key: "mediaMime", type: "string", size: 255, required: true },
  { key: "audience", type: "string", size: 9, required: true },
  { key: "createdAt", type: "datetime", required: true },
  { key: "expiresAt", type: "datetime", required: true },
], [
  ["story_owner_created", "key", ["ownerId", "createdAt"]],
  ["story_created", "key", ["createdAt"]],
  ["story_media_lookup", "key", ["mediaId"]],
]);

await ensurePrivateTable("follows", "Social follows", [
  { key: "followerId", type: "string", size: 10, required: true },
  { key: "followedId", type: "string", size: 10, required: true },
  { key: "status", type: "string", size: 8, required: true },
  { key: "createdAt", type: "datetime", required: true },
], [
  ["follow_pair_unique", "unique", ["followerId", "followedId"]],
  ["follower_lookup", "key", ["followerId", "createdAt"]],
  ["followed_lookup", "key", ["followedId", "status"]],
]);

await ensurePrivateTable("social_likes", "Social post likes", [
  { key: "postId", type: "string", size: 10, required: true },
  { key: "userId", type: "string", size: 10, required: true },
  { key: "createdAt", type: "datetime", required: true },
], [
  ["like_pair_unique", "unique", ["postId", "userId"]],
  ["like_post_lookup", "key", ["postId"]],
]);

await ensurePrivateTable("social_polls", "Social polls", [
  { key: "postId", type: "string", size: 10, required: true },
  { key: "createdAt", type: "datetime", required: true },
], [
  ["poll_post_unique", "unique", ["postId"]],
]);

await ensurePrivateTable("social_poll_options", "Social poll options", [
  { key: "pollId", type: "string", size: 10, required: true },
  { key: "optionIndex", type: "integer", required: true },
  { key: "text", type: "string", size: 80, required: true },
], [
  ["poll_option_lookup", "key", ["pollId", "optionIndex"]],
]);

await ensurePrivateTable("social_poll_votes", "Social poll votes", [
  { key: "pollId", type: "string", size: 10, required: true },
  { key: "optionIndex", type: "integer", required: true },
  { key: "userId", type: "string", size: 10, required: true },
  { key: "createdAt", type: "datetime", required: true },
], [
  ["poll_user_unique", "unique", ["pollId", "userId"]],
  ["poll_option_votes", "key", ["pollId", "optionIndex"]],
]);

await ensurePrivateTable("social_bookmarks", "Private social bookmarks", [
  { key: "postId", type: "string", size: 10, required: true },
  { key: "userId", type: "string", size: 10, required: true },
  { key: "createdAt", type: "datetime", required: true },
], [
  ["bookmark_pair_unique", "unique", ["postId", "userId"]],
  ["bookmark_user_created", "key", ["userId", "createdAt"]],
]);

await ensurePrivateTable("social_reports", "Social content reports", [
  { key: "postId", type: "string", size: 10, required: true },
  { key: "reporterId", type: "string", size: 10, required: true },
  { key: "reason", type: "string", size: 24, required: true },
  { key: "details", type: "string", size: 500, required: false },
  { key: "status", type: "string", size: 12, required: true },
  { key: "createdAt", type: "datetime", required: true },
], [
  ["report_post_reporter_unique", "unique", ["postId", "reporterId"]],
  ["report_status_created", "key", ["status", "createdAt"]],
  ["report_post_lookup", "key", ["postId"]],
]);

const mediaBucketId = process.env.APPWRITE_STORAGE_BUCKET_ID || "media";
await getOrCreate(
  `/storage/buckets/${encodeURIComponent(mediaBucketId)}`,
  "/storage/buckets",
  {
    bucketId: mediaBucketId,
    name: "Private media",
    permissions: [],
    fileSecurity: true,
    enabled: true,
    maximumFileSize: 10 * 1024 * 1024,
    allowedFileExtensions: ["jpg", "jpeg", "png", "webp", "gif", "mp4", "webm", "ogg", "mp3", "wav", "pdf"],
    compression: "none",
    encryption: true,
    antivirus: true,
  },
);

console.log(`Private identity, messaging, community, and social tables are ready in database "${databaseId}".`);
