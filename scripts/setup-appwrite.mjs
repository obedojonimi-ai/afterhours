import { setTimeout as delay } from "node:timers/promises";

const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT?.replace(/\/$/, "");
const project = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const key = process.env.APPWRITE_API_KEY;
const database = process.env.APPWRITE_DATABASE_ID || "afterhours";
if (!endpoint || !project || !key) throw new Error("Set NEXT_PUBLIC_APPWRITE_ENDPOINT, NEXT_PUBLIC_APPWRITE_PROJECT_ID, and APPWRITE_API_KEY first.");

async function call(path, method = "GET", body, allowConflict = false) {
  const response = await fetch(`${endpoint}${path}`, {
    method,
    headers: { "X-Appwrite-Project": project, "X-Appwrite-Key": key, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok && !(allowConflict && response.status === 409)) throw new Error(`${method} ${path} (${response.status}): ${data.message || response.statusText}`);
  return data;
}
async function exists(path) {
  const response = await fetch(`${endpoint}${path}`, { headers: { "X-Appwrite-Project": project, "X-Appwrite-Key": key } });
  if (response.status === 404) return false;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`GET ${path} (${response.status}): ${data.message || response.statusText}`);
  return true;
}

const tables = {
  profiles: { username: "s20", userId: "s36", createdAt: "s40", themeMode: "s8?", accentColor: "s7?", avatarImage: "s36?", chatBackground: "s36?" },
  friendships: { from: "s36", to: "s36", status: "s12", createdAt: "s40", respondedAt: "s40?" },
  invitations: { conversationId: "s36", from: "s36", to: "s36", status: "s12", createdAt: "s40", respondedAt: "s40?" },
  conversations: { kind: "s12", participants: "a36?", title: "s48?", ownerId: "s36?", createdAt: "s40" },
  memberships: { conversationId: "s36", userId: "s36", joinedAt: "s40", leftAt: "s40?" },
  messages: { conversationId: "s36", senderId: "s36", body: "s2000", createdAt: "s40", deletedFor: "a36?" },
  read_states: { userId: "s36", conversationId: "s36", readAt: "s40" },
  blocks: { from: "s36", to: "s36", createdAt: "s40" },
  reports: { reporterId: "s36", targetId: "s36?", conversationId: "s36?", reason: "s500", createdAt: "s40" },
};

if (!(await exists(`/tablesdb/${database}`))) await call("/tablesdb", "POST", { databaseId: database, name: "Afterhours" });
if (!(await exists("/storage/buckets/afterhours-media"))) {
  await call("/storage/buckets", "POST", {
    bucketId: "afterhours-media",
    name: "Afterhours private profile media",
    permissions: [],
    fileSecurity: true,
    maximumFileSize: 200000,
    allowedFileExtensions: ["webp"],
  });
}
for (const [id, fields] of Object.entries(tables)) {
  await call(`/tablesdb/${database}/tables`, "POST", { tableId: id, name: id[0].toUpperCase() + id.slice(1), permissions: [], rowSecurity: true }, true);
  for (const [keyName, shape] of Object.entries(fields)) {
    const array = shape.startsWith("a");
    const size = Number(shape.slice(1).replace("?", ""));
    const optional = shape.endsWith("?");
    const type = shape.startsWith("d") ? "datetime" : "string";
    const path = `/tablesdb/${database}/tables/${id}/columns/${type}`;
    await call(path, "POST", { key: keyName, ...(type === "string" ? { size } : {}), required: !optional, ...(array ? { array: true } : {}) }, true);
    if (optional) await call(`/tablesdb/${database}/tables/${id}/columns/${type}/${keyName}`, "PATCH", { required: false, default: array ? null : "" }, true);
  }
  for (let attempt = 0; attempt < 30; attempt++) {
    const current = await call(`/tablesdb/${database}/tables/${id}`);
    if ((current.columns || []).every((column) => column.status === "available")) break;
    await delay(1000);
    if (attempt === 29) throw new Error(`Timed out waiting for ${id} columns to become available.`);
  }
}

const indexes = [
  ["profiles", "username_unique", "unique", ["username"]],
  ["friendships", "from_idx", "key", ["from"]],
  ["friendships", "to_idx", "key", ["to"]],
  ["invitations", "to_idx", "key", ["to"]],
  ["invitations", "from_idx", "key", ["from"]],
  ["invitations", "conversation_idx", "key", ["conversationId"]],
  ["memberships", "conversation_idx", "key", ["conversationId"]],
  ["memberships", "user_idx", "key", ["userId"]],
  ["messages", "conversation_idx", "key", ["conversationId"]],
  ["messages", "conversation_created_idx", "key", ["conversationId", "createdAt"]],
  ["messages", "conversation_sender_created_idx", "key", ["conversationId", "senderId", "createdAt"]],
  ["messages", "sender_created_idx", "key", ["senderId", "createdAt"]],
  ["messages", "sender_idx", "key", ["senderId"]],
  ["read_states", "user_idx", "key", ["userId"]],
  ["read_states", "conversation_idx", "key", ["conversationId"]],
  ["blocks", "from_idx", "key", ["from"]],
  ["blocks", "to_idx", "key", ["to"]],
];
for (const [tableId, keyName, type, columns] of indexes) {
  await call(`/tablesdb/${database}/tables/${tableId}/indexes`, "POST", { key: keyName, type, columns }, true);
}
console.log(`Free serverless TablesDB “${database}” is ready (${Object.keys(tables).length} tables).`);
