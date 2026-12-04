import { NextResponse } from "next/server";
import {
  createAuthUser,
  createEmailSession,
  createUserProfile,
  deleteAuthUser,
  getSessionCookieName,
} from "@/lib/appwrite/server";
import { authCookieOptions, getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";
import { isAuthRateLimited } from "@/lib/auth/rate-limit";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  if (isAuthRateLimited(request)) return NextResponse.json({ error: "Too many attempts. Please wait and try again." }, { status: 429 });
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 8192) return NextResponse.json({ error: "The submitted details are too large." }, { status: 413 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter valid account details." }, { status: 400 });
  }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Enter valid account details." }, { status: 400 });

  const values = body as Record<string, unknown>;
  const displayName = typeof values.displayName === "string" ? values.displayName.trim() : "";
  const username = typeof values.username === "string" ? values.username.trim().toLowerCase() : "";
  const email = typeof values.email === "string" ? values.email.trim().toLowerCase() : "";
  const password = typeof values.password === "string" ? values.password : "";

  if (displayName.length < 1 || displayName.length > 80) return NextResponse.json({ error: "Enter a display name (up to 80 characters)." }, { status: 400 });
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return NextResponse.json({ error: "Username must use 3–24 lowercase letters, numbers, or underscores." }, { status: 400 });
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (password.length < 8 || password.length > 256) return NextResponse.json({ error: "Password must be 8–256 characters." }, { status: 400 });

  let authUserId: string | undefined;
  let profileId: string | undefined;
  try {
    const user = await createAuthUser({ email, password, displayName });
    authUserId = user.$id;
    const profile = await createUserProfile(authUserId, username, displayName);
    profileId = profile.id;
    const session = await createEmailSession(email, password);
    const response = NextResponse.json({ user: profile }, { status: 201 });
    response.cookies.set(getSessionCookieName(), session.secret, authCookieOptions(session.expire));
    return response;
  } catch (error) {
    if (authUserId && !profileId) {
      await deleteAuthUser(authUserId).catch(() => undefined);
    }
    if (profileId) {
      // If creating the session failed, keep the account intact so the user can log in.
      return NextResponse.json({ error: "Account created. Please log in to continue." }, { status: 201 });
    }
    if (getErrorStatus(error) === 409) return NextResponse.json({ error: "Email or username is already in use." }, { status: 409 });
    return NextResponse.json({ error: "We could not create your account right now. Check the Appwrite setup and try again." }, { status: 503 });
  }
}
