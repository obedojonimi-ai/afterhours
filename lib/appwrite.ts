import "server-only";

const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT?.replace(/\/$/, "");
const project = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const key = process.env.APPWRITE_API_KEY;
const database = process.env.APPWRITE_DATABASE_ID;

export function config() {
  if (!endpoint || !project || !key || !database) {
    throw new Error("Appwrite is not configured. Add the required variables to .env.local.");
  }
  return { endpoint, project, key, database };
}

export async function verifyJwt(jwt: string) {
  const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT?.replace(/\/$/, "");
  const project = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
  if (!endpoint || !project) throw new Error("Appwrite endpoint and project ID are missing.");
  const response = await fetch(`${endpoint}/account`, {
    headers: { "X-Appwrite-Project": project, "X-Appwrite-JWT": jwt },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Your session has expired. Please sign in again.");
  return response.json() as Promise<{ $id: string; email: string; name: string }>;
}

export async function dbRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const { endpoint, project, key } = config();
  const response = await fetch(`${endpoint}${path}`, {
    method,
    headers: {
      "X-Appwrite-Project": project,
      "X-Appwrite-Key": key,
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || "Appwrite request failed") as Error & { code?: number };
    error.code = response.status;
    throw error;
  }
  return data as T;
}

export function collection(id: string) {
  const { database } = config();
  return `/tablesdb/${database}/tables/${id}/rows`;
}

export function queryEqual(field: string, value: string) {
  return JSON.stringify({ method: "equal", attribute: field, values: [value] });
}

export function documentId() {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 32);
}
