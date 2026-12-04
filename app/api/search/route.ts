import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionCookieName, searchPlatform } from "@/lib/appwrite/server";
import { getErrorStatus } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to search." }, { status: 401, headers });
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (q.length > 60) return NextResponse.json({ error: "Search query is too long." }, { status: 400, headers });
  try {
    const results = await searchPlatform(session, q);
    return results
      ? NextResponse.json(results, { headers })
      : NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Search is unavailable right now." }, { status: 503, headers });
  }
}
