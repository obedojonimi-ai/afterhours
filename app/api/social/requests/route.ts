import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionCookieName, listFollowRequests, respondFollowRequest } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to view follow requests." }, { status: 401, headers });
  try {
    const requests = await listFollowRequests(session);
    return requests
      ? NextResponse.json({ requests }, { headers })
      : NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Follow requests are unavailable right now." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to respond to follow requests." }, { status: 401, headers });
  let payload: unknown;
  try { payload = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400, headers }); }
  if (!payload || typeof payload !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400, headers });
  const values = payload as Record<string, unknown>;
  if (
    Object.keys(values).some((k) => !["followerId", "accept"].includes(k)) ||
    typeof values.followerId !== "string" ||
    !/^\d{10}$/.test(values.followerId) ||
    typeof values.accept !== "boolean"
  ) {
    return NextResponse.json({ error: "Invalid follow request response." }, { status: 400, headers });
  }
  try {
    const result = await respondFollowRequest(session, values.followerId, values.accept);
    return result
      ? NextResponse.json(result, { headers })
      : NextResponse.json({ error: "Follow request not found." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Could not update follow request." }, { status: 503, headers });
  }
}
