import "server-only";

const windows = new Map<string, number[]>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS = 8;

export function isAuthRateLimited(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  const key = request.headers.get("x-real-ip") || forwardedFor || "local";
  const now = Date.now();
  const recent = (windows.get(key) ?? []).filter((timestamp) => now - timestamp < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS) {
    windows.set(key, recent);
    return true;
  }
  recent.push(now);
  windows.set(key, recent);
  if (windows.size > 5000) {
    for (const [entry, timestamps] of windows) {
      if (timestamps.every((timestamp) => now - timestamp >= WINDOW_MS)) windows.delete(entry);
    }
  }
  return false;
}
