import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { addCommunityMember, deleteCommunityMessage, getSessionCookieName, listCommunityMembers, listCommunityMessages, publishCommunityMessage, removeCommunityMember } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };
type Kind = "group" | "channel";

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; communityId: string }> }) {
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to view this community." }, { status: 401, headers });
  const { kind, communityId } = await params;
  if (kind !== "group" && kind !== "channel" || !/^\d{10}$/.test(communityId)) return NextResponse.json({ error: "That community is unavailable." }, { status: 404, headers });
  try {
    const [messages, members] = await Promise.all([
      listCommunityMessages(session, kind as Kind, communityId),
      listCommunityMembers(session, kind as Kind, communityId),
    ]);
    return messages && members
      ? NextResponse.json({ messages, members }, { headers })
      : NextResponse.json({ error: "You are not a member of this community." }, { status: 403, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Community messages are unavailable." }, { status: 503, headers });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ kind: string; communityId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  if (Number(request.headers.get("content-length") ?? 0) > 8192) return NextResponse.json({ error: "The request is too large." }, { status: 413, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to post here." }, { status: 401, headers });
  const { kind, communityId } = await params;
  if (kind !== "group" && kind !== "channel" || !/^\d{10}$/.test(communityId)) return NextResponse.json({ error: "That community is unavailable." }, { status: 404, headers });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Enter a valid message." }, { status: 400, headers }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Enter a valid message." }, { status: 400, headers });
  const values = body as Record<string, unknown>;
  if (Object.keys(values).some((key) => !["body", "operationId"].includes(key))) return NextResponse.json({ error: "Enter a valid message." }, { status: 400, headers });
  const messageBody = typeof values.body === "string" ? values.body.trim() : "";
  const operationId = typeof values.operationId === "string" && /^[a-f0-9-]{36}$/i.test(values.operationId) ? values.operationId : null;
  if (!messageBody || messageBody.length > 4000) return NextResponse.json({ error: "Messages must contain 1 to 4,000 characters." }, { status: 400, headers });
  if (!operationId) return NextResponse.json({ error: "The message could not be submitted." }, { status: 400, headers });
  try {
    const message = await publishCommunityMessage(session, kind as Kind, communityId, messageBody, operationId);
    return message ? NextResponse.json({ message }, { status: 201, headers }) : NextResponse.json({ error: "You don’t have permission to post here." }, { status: 403, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Your message could not be posted." }, { status: 503, headers });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ kind: string; communityId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to manage members." }, { status: 401, headers });
  const { kind, communityId } = await params;
  if (kind !== "group" && kind !== "channel" || !/^\d{10}$/.test(communityId)) return NextResponse.json({ error: "That community is unavailable." }, { status: 404, headers });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400, headers }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400, headers });
  const values = body as Record<string, unknown>;
  if (typeof values.messageId === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(values.messageId)) {
    try {
      const deleted = await deleteCommunityMessage(session, kind as Kind, communityId, values.messageId);
      return deleted ? NextResponse.json({ deleted: true }, { headers }) : NextResponse.json({ error: "Message could not be deleted." }, { status: 403, headers });
    } catch (error) {
      if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
      return NextResponse.json({ error: "Could not delete message." }, { status: 503, headers });
    }
  }
  const memberId = values.memberId;
  if (typeof memberId !== "string" || !/^\d{10}$/.test(memberId)) return NextResponse.json({ error: "Choose a valid 10-digit account ID." }, { status: 400, headers });
  try {
    const added = await addCommunityMember(session, kind as Kind, communityId, memberId);
    return added ? NextResponse.json({ added: true }, { headers }) : NextResponse.json({ error: "Only the owner can add a new member; the account may already be a member." }, { status: 403, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "The member could not be added." }, { status: 503, headers });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ kind: string; communityId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to manage members." }, { status: 401, headers });
  const { kind, communityId } = await params;
  if (kind !== "group" && kind !== "channel" || !/^\d{10}$/.test(communityId)) return NextResponse.json({ error: "That community is unavailable." }, { status: 404, headers });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400, headers }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400, headers });
  const values = body as Record<string, unknown>;
  if (typeof values.messageId === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(values.messageId)) {
    try {
      const deleted = await deleteCommunityMessage(session, kind as Kind, communityId, values.messageId);
      return deleted ? NextResponse.json({ deleted: true }, { headers }) : NextResponse.json({ error: "Message could not be deleted." }, { status: 403, headers });
    } catch (error) {
      if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
      return NextResponse.json({ error: "Could not delete message." }, { status: 503, headers });
    }
  }
  const memberId = values.memberId;
  if (typeof memberId !== "string" || !/^\d{10}$/.test(memberId)) return NextResponse.json({ error: "Choose a valid 10-digit account ID." }, { status: 400, headers });
  try {
    const removed = await removeCommunityMember(session, kind as Kind, communityId, memberId);
    return removed ? NextResponse.json({ removed: true }, { headers }) : NextResponse.json({ error: "Only the owner can remove non-owner members." }, { status: 403, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Could not remove member." }, { status: 503, headers });
  }
}
