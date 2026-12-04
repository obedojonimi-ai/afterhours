import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createCommunity, getSessionCookieName, listCommunities } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };
type Kind = "group" | "channel";
function isKind(value: string | null): value is Kind { return value === "group" || value === "channel"; }

export async function GET(request: Request) {
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to view your communities." }, { status: 401, headers });
  const kind = new URL(request.url).searchParams.get("kind");
  if (!isKind(kind)) return NextResponse.json({ error: "Choose groups or channels." }, { status: 400, headers });
  try {
    const communities = await listCommunities(session, kind);
    return communities ? NextResponse.json({ communities }, { headers }) : NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Communities are unavailable right now." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  if (Number(request.headers.get("content-length") ?? 0) > 8192) return NextResponse.json({ error: "The request is too large." }, { status: 413, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to create a community." }, { status: 401, headers });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Enter valid community details." }, { status: 400, headers }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Enter valid community details." }, { status: 400, headers });
  const values = body as Record<string, unknown>;
  if (Object.keys(values).some((key) => !["kind", "name", "description"].includes(key)) || !isKind(typeof values.kind === "string" ? values.kind : null)) {
    return NextResponse.json({ error: "Choose a valid community type." }, { status: 400, headers });
  }
  const kind = values.kind as Kind;
  const name = typeof values.name === "string" ? values.name.trim() : "";
  const description = typeof values.description === "string" ? values.description.trim() : "";
  if (!name || name.length > 80 || description.length > 500) return NextResponse.json({ error: "Names must be 1–80 characters and descriptions up to 500 characters." }, { status: 400, headers });
  try {
    const community = await createCommunity(session, kind, name, description);
    return community ? NextResponse.json({ community }, { status: 201, headers }) : NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "The community could not be created. Try again." }, { status: 503, headers });
  }
}
