import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionCookieName, shareSocialPost } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  }
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) {
    return NextResponse.json({ error: "Sign in to share posts." }, { status: 401, headers });
  }
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Choose a valid post to share." }, { status: 400, headers });
  }
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Choose a valid post to share." }, { status: 400, headers });
  }
  const values = payload as Record<string, unknown>;
  if (Object.keys(values).some((key) => !["postId", "targetKind", "targetId"].includes(key))) {
    return NextResponse.json({ error: "Choose a valid share destination." }, { status: 400, headers });
  }
  const { postId, targetKind, targetId } = values;
  if (typeof postId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(postId)) {
    return NextResponse.json({ error: "Choose a valid post." }, { status: 400, headers });
  }
  if (targetKind !== "chat" && targetKind !== "group") {
    return NextResponse.json({ error: "Choose a chat or group." }, { status: 400, headers });
  }
  if (typeof targetId !== "string" || !/^\d{10}$/.test(targetId)) {
    return NextResponse.json({ error: "Enter a valid 10-digit destination ID." }, { status: 400, headers });
  }
  try {
    const shared = await shareSocialPost(session, postId, targetKind, targetId);
    return shared
      ? NextResponse.json({ shared }, { status: 201, headers })
      : NextResponse.json({ error: "This post or destination is unavailable." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) {
      return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    }
    return NextResponse.json({ error: "The post could not be shared." }, { status: 503, headers });
  }
}
