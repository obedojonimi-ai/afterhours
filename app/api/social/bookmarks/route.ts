import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionCookieName, listBookmarkedPosts, toggleSocialBookmark } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to view bookmarks." }, { status: 401, headers });
  try {
    const posts = await listBookmarkedPosts(session);
    return posts ? NextResponse.json({ posts }, { headers }) : NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Bookmarks are unavailable right now." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to bookmark posts." }, { status: 401, headers });
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Choose a valid post." }, { status: 400, headers });
  }
  if (!payload || typeof payload !== "object" || Object.keys(payload).some((key) => key !== "postId")) {
    return NextResponse.json({ error: "Choose a valid post." }, { status: 400, headers });
  }
  const postId = (payload as Record<string, unknown>).postId;
  if (typeof postId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(postId)) {
    return NextResponse.json({ error: "Choose a valid post." }, { status: 400, headers });
  }
  try {
    const result = await toggleSocialBookmark(session, postId);
    return result
      ? NextResponse.json(result, { headers })
      : NextResponse.json({ error: "Post could not be bookmarked." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Bookmark could not be updated." }, { status: 503, headers });
  }
}
