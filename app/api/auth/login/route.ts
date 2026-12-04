import { NextResponse } from "next/server";
import { createEmailSession, getSessionCookieName, getUserProfile } from "@/lib/appwrite/server";
import { authCookieOptions, isSameOriginRequest } from "@/lib/auth/request";
import { isAuthRateLimited } from "@/lib/auth/rate-limit";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  if (isAuthRateLimited(request)) return NextResponse.json({ error: "Too many attempts. Please wait and try again." }, { status: 429 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  const values = body as Record<string, unknown>;
  const email = typeof values.email === "string" ? values.email.trim().toLowerCase() : "";
  const password = typeof values.password === "string" ? values.password : "";
  if (!email || email.length > 254 || !password || password.length > 256) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }

  try {
    const session = await createEmailSession(email, password);
    const profile = await getUserProfile(session.secret);
    if (!profile) return NextResponse.json({ error: "This account is not fully set up. Contact support." }, { status: 403 });
    const response = NextResponse.json({ user: profile });
    response.cookies.set(getSessionCookieName(), session.secret, authCookieOptions(session.expire));
    return response;
  } catch {
    return NextResponse.json({ error: "Email or password is incorrect, or sign-in is temporarily unavailable." }, { status: 401 });
  }
}
