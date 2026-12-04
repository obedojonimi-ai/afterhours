import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { followAccount, getSessionCookieName, unfollowUser } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to follow accounts." }, { status: 401, headers });
  const { userId } = await params;
  if (!/^\d{10}$/.test(userId)) return NextResponse.json({ error: "Enter a valid account ID." }, { status: 400, headers });
  try {
    const status = await followAccount(session, userId);
    return status ? NextResponse.json({ status }, { headers }) : NextResponse.json({ error: "That account is unavailable." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "The follow request could not be saved." }, { status: 503, headers });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to unfollow accounts." }, { status: 401, headers });
  const { userId } = await params;
  if (!/^\d{10}$/.test(userId)) return NextResponse.json({ error: "Enter a valid account ID." }, { status: 400, headers });
  try {
    const result = await unfollowUser(session, userId);
    return result ? NextResponse.json(result, { headers }) : NextResponse.json({ error: "This account cannot be unfollowed." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Could not unfollow this account." }, { status: 503, headers });
  }
}
