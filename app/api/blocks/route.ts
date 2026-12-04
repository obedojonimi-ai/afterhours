import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { blockUser, getSessionCookieName, listBlockedUsers, unblockUser } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

async function sessionSecret() {
  return (await cookies()).get(getSessionCookieName())?.value;
}

async function parseUserId(request: Request): Promise<string | NextResponse> {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 1024) {
    return NextResponse.json({ error: "Request is too large." }, { status: 413, headers });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter a valid 10-digit ID." }, { status: 400, headers });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Enter a valid 10-digit ID." }, { status: 400, headers });
  }
  const values = body as Record<string, unknown>;
  if (Object.keys(values).some((key) => key !== "userId") || typeof values.userId !== "string" || !/^\d{10}$/.test(values.userId)) {
    return NextResponse.json({ error: "Enter a valid 10-digit ID." }, { status: 400, headers });
  }
  return values.userId;
}

export async function GET() {
  const session = await sessionSecret();
  if (!session) return NextResponse.json({ error: "Sign in to view blocked accounts." }, { status: 401, headers });
  try {
    const blockedUsers = await listBlockedUsers(session);
    return blockedUsers
      ? NextResponse.json({ blockedUsers }, { headers })
      : NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Blocked accounts are unavailable right now." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  const parsed = await parseUserId(request);
  if (parsed instanceof NextResponse) return parsed;
  const session = await sessionSecret();
  if (!session) return NextResponse.json({ error: "Sign in to block accounts." }, { status: 401, headers });
  try {
    const result = await blockUser(session, parsed);
    return result
      ? NextResponse.json(result, { headers })
      : NextResponse.json({ error: "That account could not be blocked." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "The account could not be blocked right now." }, { status: 503, headers });
  }
}

export async function DELETE(request: Request) {
  const parsed = await parseUserId(request);
  if (parsed instanceof NextResponse) return parsed;
  const session = await sessionSecret();
  if (!session) return NextResponse.json({ error: "Sign in to unblock accounts." }, { status: 401, headers });
  try {
    const result = await unblockUser(session, parsed);
    return result
      ? NextResponse.json(result, { headers })
      : NextResponse.json({ error: "That account could not be unblocked." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "The account could not be unblocked right now." }, { status: 503, headers });
  }
}
