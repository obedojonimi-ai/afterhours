import { NextRequest, NextResponse } from "next/server";
import { config, verifyJwt } from "@/lib/appwrite";

export async function POST(request: NextRequest) {
  try {
    const { jwt } = await request.json();
    if (typeof jwt !== "string" || jwt.length > 4096) return NextResponse.json({ error: "Invalid session" }, { status: 400 });
    await verifyJwt(jwt);
    const { project } = config();
    const response = NextResponse.json({ ok: true });
    response.cookies.set("anon_session", jwt, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 15 });
    response.cookies.set("anon_project", project, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 15 });
    return response;
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Session failed" }, { status: 401 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const currentJwt = request.cookies.get("anon_session")?.value;
    if (!currentJwt) return NextResponse.json({ error: "Sign in to continue" }, { status: 401 });
    const user = await verifyJwt(currentJwt);
    const { endpoint, project, key } = config();
    const renewed = await fetch(`${endpoint}/users/${encodeURIComponent(user.$id)}/jwts`, {
      method: "POST", headers: { "X-Appwrite-Project": project, "X-Appwrite-Key": key, "Content-Type": "application/json" },
      body: "{}", cache: "no-store",
    });
    if (!renewed.ok) return NextResponse.json({ error: "Could not renew your session." }, { status: 502 });
    const { jwt } = await renewed.json() as { jwt?: string };
    if (!jwt) return NextResponse.json({ error: "Could not renew your session." }, { status: 502 });
    await verifyJwt(jwt);
    const response = NextResponse.json({ ok: true });
    response.cookies.set("anon_session", jwt, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 15 });
    return response;
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Session renewal failed." }, { status: 401 });
  }
}

export async function DELETE(request: NextRequest) {
  const response = NextResponse.json({ ok: true });
  const { endpoint, project, key } = config();
  const jwt = request.cookies.get("anon_session")?.value;
  const sessionId = request.cookies.get("anon_appwrite_session")?.value;
  if (jwt && sessionId) {
    try {
      const user = await verifyJwt(jwt);
      await fetch(`${endpoint}/users/${encodeURIComponent(user.$id)}/sessions/${encodeURIComponent(sessionId)}`, {
        method: "DELETE", headers: { "X-Appwrite-Project": project, "X-Appwrite-Key": key }, cache: "no-store",
      });
    } catch { /* Expired sessions are still cleared locally below. */ }
  }
  response.cookies.delete("anon_session");
  response.cookies.delete("anon_project");
  response.cookies.delete("anon_appwrite_session");
  return response;
}
