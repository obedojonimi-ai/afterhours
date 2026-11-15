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

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete("anon_session");
  response.cookies.delete("anon_project");
  return response;
}
