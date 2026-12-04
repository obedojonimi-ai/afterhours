import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionCookieName, togglePostLike } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request, { params }: { params: Promise<{ postId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to like posts." }, { status: 401, headers });
  const { postId } = await params;
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(postId)) return NextResponse.json({ error: "Choose a valid post." }, { status: 400, headers });
  try {
    const result = await togglePostLike(session, postId);
    return result ? NextResponse.json(result, { headers }) : NextResponse.json({ error: "Post not found." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Could not update like right now." }, { status: 503, headers });
  }
}
