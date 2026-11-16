import { NextRequest, NextResponse } from "next/server";
import { collection, config, dbRequest, queryEqual, verifyJwt } from "@/lib/appwrite";

type Rows = { rows: { $id: string; userId: string; username: string }[] };

export async function POST(request: NextRequest) {
  try {
    const input = await request.json();
    const username = String(input.username || "").trim().toLowerCase();
    const password = String(input.password || "");
    if (!/^[a-z0-9_]{3,20}$/.test(username) || password.length < 8 || password.length > 256) {
      return NextResponse.json({ error: "Enter a valid username and password." }, { status: 400 });
    }

    const { endpoint, project, key } = config();
    let accountEmail = "";
    let newUserId = "";
    if (input.mode === "signup") {
      accountEmail = String(input.email || "").trim().toLowerCase();
      const name = String(input.name || username).trim().slice(0, 128) || username;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(accountEmail)) return NextResponse.json({ error: "Enter a valid recovery email address." }, { status: 400 });
      const params = new URLSearchParams();
      params.append("queries[]", queryEqual("username", username));
      params.set("limit", "1");
      const existing = await dbRequest<Rows>(`${collection("profiles")}?${params}`);
      if (existing.rows.length) return NextResponse.json({ error: "That username is already taken." }, { status: 409 });

      newUserId = crypto.randomUUID().replaceAll("-", "");
      const created = await fetch(`${endpoint}/account`, {
        method: "POST", headers: { "X-Appwrite-Project": project, "Content-Type": "application/json" },
        body: JSON.stringify({ userId: newUserId, email: accountEmail, password, name }), cache: "no-store",
      });
      if (!created.ok) {
        const result = await created.json().catch(() => ({}));
        return NextResponse.json({ error: result.message || "Could not create your account." }, { status: created.status });
      }
      try {
        await dbRequest(collection("profiles"), "POST", { rowId: newUserId, data: { userId: newUserId, username, createdAt: new Date().toISOString() }, permissions: [] });
      } catch (error) {
        await fetch(`${endpoint}/users/${encodeURIComponent(newUserId)}`, { method: "DELETE", headers: { "X-Appwrite-Project": project, "X-Appwrite-Key": key }, cache: "no-store" }).catch(() => undefined);
        throw error;
      }
    } else {
    const params = new URLSearchParams();
    params.append("queries[]", queryEqual("username", username));
    params.set("limit", "2");
    const profiles = await dbRequest<Rows>(`${collection("profiles")}?${params}`);
    const userId = profiles.rows[0]?.userId;
    if (!userId || profiles.rows.length !== 1) return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });

    const accountResponse = await fetch(`${endpoint}/users/${encodeURIComponent(userId)}`, {
      headers: { "X-Appwrite-Project": project, "X-Appwrite-Key": key }, cache: "no-store",
    });
    if (!accountResponse.ok) return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    const account = await accountResponse.json() as { email?: string };
    if (!account.email) return NextResponse.json({ error: "This account cannot sign in right now." }, { status: 401 });
    accountEmail = account.email;
    }

    const login = await fetch(`${endpoint}/account/sessions/email`, {
      method: "POST", headers: { "X-Appwrite-Project": project, "Content-Type": "application/json" },
      body: JSON.stringify({ email: accountEmail, password }), cache: "no-store",
    });
    if (!login.ok) return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    const session = await login.json() as { $id?: string };
    if (!session.$id) return NextResponse.json({ error: "Appwrite did not establish a session." }, { status: 502 });

    const appwriteCookie = login.headers.get("set-cookie");
    const fallbackCookie = login.headers.get("x-fallback-cookies");
    if (!appwriteCookie && !fallbackCookie) return NextResponse.json({ error: "Appwrite did not establish a session. Check the project auth settings." }, { status: 502 });
    const sessionHeaders: Record<string, string> = { "X-Appwrite-Project": project, "Content-Type": "application/json" };
    if (fallbackCookie) sessionHeaders["X-Fallback-Cookies"] = fallbackCookie;
    else if (appwriteCookie) sessionHeaders.Cookie = appwriteCookie.split(";")[0];
    const jwtResponse = await fetch(`${endpoint}/account/jwts`, {
      method: "POST", headers: sessionHeaders,
      body: "{}", cache: "no-store",
    });
    if (!jwtResponse.ok) return NextResponse.json({ error: "Could not establish a secure app session." }, { status: 502 });
    const { jwt } = await jwtResponse.json() as { jwt?: string };
    if (!jwt) return NextResponse.json({ error: "Could not establish a secure app session." }, { status: 502 });
    await verifyJwt(jwt);

    const response = NextResponse.json({ ok: true });
    response.cookies.set("anon_session", jwt, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 15 });
    response.cookies.set("anon_project", project, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 15 });
    response.cookies.set("anon_appwrite_session", session.$id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return response;
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Sign-in failed." }, { status: 400 });
  }
}
