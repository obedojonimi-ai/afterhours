import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createSocialPost, deleteSocialPost, editSocialPost, getSessionCookieName, listSocialPosts, listSocialReplies } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to view the feed." }, { status: 401, headers });
  const params = new URL(request.url).searchParams;
  const feed = params.get("feed") ?? "for-you";
  const before = params.get("before") ?? undefined;
  const parentPostId = params.get("replies") ?? undefined;
  if (parentPostId) {
    if (!/^\d{10}$/.test(parentPostId)) return NextResponse.json({ error: "Choose a valid post." }, { status: 400, headers });
    try {
      const replies = await listSocialReplies(session, parentPostId);
      return replies ? NextResponse.json({ replies }, { headers }) : NextResponse.json({ error: "Replies are unavailable." }, { status: 404, headers });
    } catch (error) {
      if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
      return NextResponse.json({ error: "Replies are unavailable right now." }, { status: 503, headers });
    }
  }
  if (feed !== "for-you" && feed !== "following") return NextResponse.json({ error: "Choose a valid feed." }, { status: 400, headers });
  try {
    const posts = await listSocialPosts(session, feed, before);
    return posts ? NextResponse.json({ posts }, { headers }) : NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "The feed is unavailable right now." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  if (Number(request.headers.get("content-length") ?? 0) > 8192) return NextResponse.json({ error: "The post is too large." }, { status: 413, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to publish." }, { status: 401, headers });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Enter a valid post." }, { status: 400, headers }); }
  if (!body || typeof body !== "object" || Object.keys(body).some((key) => !["body", "parentPostId", "postType", "pollOptions", "audience"].includes(key))) return NextResponse.json({ error: "Enter a valid post." }, { status: 400, headers });
  const values = body as Record<string, unknown>;
  const text = typeof values.body === "string" ? values.body.trim() : "";
  const parentPostId = values.parentPostId;
  const postType = values.postType ?? (parentPostId ? "reply" : "post");
  if (typeof postType !== "string" || !["post", "reply", "repost", "quote", "poll"].includes(postType)) {
    return NextResponse.json({ error: "Choose a valid post type." }, { status: 400, headers });
  }
  if (parentPostId !== undefined && (typeof parentPostId !== "string" || !/^\d{10}$/.test(parentPostId))) {
    return NextResponse.json({ error: "Choose a valid post." }, { status: 400, headers });
  }
  if ((postType !== "repost" && !text) || text.length > 4000) return NextResponse.json({ error: "Posts must contain 1 to 4,000 characters." }, { status: 400, headers });
  const audience = values.audience ?? "everyone";
  if (audience !== "everyone" && audience !== "followers") {
    return NextResponse.json({ error: "Choose a valid audience." }, { status: 400, headers });
  }
  const pollOptions = values.pollOptions;
  if (postType === "poll" && (!Array.isArray(pollOptions) || pollOptions.length < 2 || pollOptions.length > 6 || pollOptions.some((option) => typeof option !== "string" || !option.trim() || option.trim().length > 80))) {
    return NextResponse.json({ error: "Polls need 2 to 6 options, each up to 80 characters." }, { status: 400, headers });
  }
  try {
    const post = await createSocialPost(
      session,
      text,
      typeof parentPostId === "string" ? parentPostId : undefined,
      postType as "post" | "reply" | "repost" | "quote" | "poll",
      postType === "poll" && Array.isArray(pollOptions) ? pollOptions.map((option) => String(option).trim()) : undefined,
      audience,
    );
    return post ? NextResponse.json({ post }, { status: 201, headers }) : NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "The post could not be published." }, { status: 503, headers });
  }
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to edit posts." }, { status: 401, headers });
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter valid post details." }, { status: 400, headers });
  }
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Enter valid post details." }, { status: 400, headers });
  }
  const values = payload as Record<string, unknown>;
  if (Object.keys(values).some((key) => !["postId", "body"].includes(key))) {
    return NextResponse.json({ error: "Enter valid post details." }, { status: 400, headers });
  }
  const postId = values.postId;
  const body = typeof values.body === "string" ? values.body.trim() : "";
  if (typeof postId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(postId)) {
    return NextResponse.json({ error: "Choose a valid post." }, { status: 400, headers });
  }
  if (!body || body.length > 4000) {
    return NextResponse.json({ error: "Posts must contain 1 to 4,000 characters." }, { status: 400, headers });
  }
  try {
    const post = await editSocialPost(session, postId, body);
    return post
      ? NextResponse.json({ post }, { headers })
      : NextResponse.json({ error: "Only the owner can edit this post." }, { status: 403, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "The post could not be edited." }, { status: 503, headers });
  }
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to delete posts." }, { status: 401, headers });
  let payload: unknown;
  try { payload = await request.json(); } catch { return NextResponse.json({ error: "Choose a valid post." }, { status: 400, headers }); }
  if (!payload || typeof payload !== "object" || Object.keys(payload).some((key) => key !== "postId")) {
    return NextResponse.json({ error: "Choose a valid post." }, { status: 400, headers });
  }
  const postId = (payload as Record<string, unknown>).postId;
  if (typeof postId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(postId)) {
    return NextResponse.json({ error: "Choose a valid post." }, { status: 400, headers });
  }
  try {
    const deleted = await deleteSocialPost(session, postId);
    return deleted ? NextResponse.json({ deleted: true }, { headers }) : NextResponse.json({ error: "Post could not be deleted." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "The post could not be deleted." }, { status: 503, headers });
  }
}
