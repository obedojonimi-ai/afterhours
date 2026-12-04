import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionCookieName, listProfilePosts, updateUserProfile } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const responseHeaders = { "Cache-Control": "no-store" };

export async function GET() {
  const sessionSecret = (await cookies()).get(getSessionCookieName())?.value;
  if (!sessionSecret) return NextResponse.json({ error: "Sign in to view your posts." }, { status: 401, headers: responseHeaders });
  try {
    const posts = await listProfilePosts(sessionSecret);
    return posts ? NextResponse.json({ posts }, { headers: responseHeaders }) : NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers: responseHeaders });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers: responseHeaders });
    return NextResponse.json({ error: "Your posts are unavailable right now." }, { status: 503, headers: responseHeaders });
  }
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers: responseHeaders });
  }
  if (Number(request.headers.get("content-length") ?? 0) > 4096) {
    return NextResponse.json({ error: "The submitted details are too large." }, { status: 413, headers: responseHeaders });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter valid profile details." }, { status: 400, headers: responseHeaders });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Enter valid profile details." }, { status: 400, headers: responseHeaders });
  }

  const values = body as Record<string, unknown>;
  const displayName = typeof values.displayName === "string" ? values.displayName.trim() : "";
  const bio = typeof values.bio === "string" ? values.bio.trim() : "";
  const isPrivate = values.isPrivate;

  if (displayName.length < 1 || displayName.length > 80) {
    return NextResponse.json({ error: "Display name must be between 1 and 80 characters." }, { status: 400, headers: responseHeaders });
  }
  if (bio.length > 160) {
    return NextResponse.json({ error: "Bio must be 160 characters or fewer." }, { status: 400, headers: responseHeaders });
  }
  if (typeof isPrivate !== "boolean") {
    return NextResponse.json({ error: "Choose a profile visibility setting." }, { status: 400, headers: responseHeaders });
  }

  const sessionSecret = (await cookies()).get(getSessionCookieName())?.value;
  if (!sessionSecret) {
    return NextResponse.json({ error: "Sign in to update your profile." }, { status: 401, headers: responseHeaders });
  }

  try {
    const user = await updateUserProfile(sessionSecret, { displayName, bio, isPrivate });
    if (!user) return NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers: responseHeaders });
    return NextResponse.json({ user }, { headers: responseHeaders });
  } catch (error) {
    if (getErrorStatus(error) === 401) {
      return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers: responseHeaders });
    }
    return NextResponse.json({ error: "We could not save your profile right now." }, { status: 503, headers: responseHeaders });
  }
}
