import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { deleteEmailSession, getSessionCookieName } from "@/lib/appwrite/server";
import { clearCookieOptions, isSameOriginRequest } from "@/lib/auth/request";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403 });
  const cookieName = getSessionCookieName();
  const secret = (await cookies()).get(cookieName)?.value;
  if (secret) await deleteEmailSession(secret).catch(() => undefined);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(cookieName, "", clearCookieOptions());
  return response;
}
