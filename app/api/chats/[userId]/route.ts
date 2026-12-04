import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { deleteChatMessage, editChatMessage, getSessionCookieName, listChatMessages } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to view messages." }, { status: 401, headers });
  const { userId } = await params;
  if (!/^\d{10}$/.test(userId)) return NextResponse.json({ error: "Enter a valid 10-digit ID." }, { status: 400, headers });
  const searchParams = new URL(request.url).searchParams;
  const before = searchParams.get("before") ?? undefined;
  const limitParam = searchParams.get("limit");
  const limit = limitParam ? Number(limitParam) || 50 : 50;
  try {
    const messages = await listChatMessages(session, userId, limit, before);
    return messages
      ? NextResponse.json({ messages }, { headers })
      : NextResponse.json({ error: "That conversation is unavailable." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Messages are unavailable right now." }, { status: 503, headers });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to edit messages." }, { status: 401, headers });
  const { userId } = await params;
  if (!/^\d{10}$/.test(userId)) return NextResponse.json({ error: "Enter a valid 10-digit ID." }, { status: 400, headers });
  let payload: unknown;
  try { payload = await request.json(); } catch { return NextResponse.json({ error: "Enter a valid message." }, { status: 400, headers }); }
  if (!payload || typeof payload !== "object") return NextResponse.json({ error: "Enter a valid message." }, { status: 400, headers });
  const values = payload as Record<string, unknown>;
  if (Object.keys(values).some((k) => !["messageId", "body"].includes(k))) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400, headers });
  }
  const messageId = values.messageId;
  const body = typeof values.body === "string" ? values.body.trim() : "";
  if (typeof messageId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(messageId)) {
    return NextResponse.json({ error: "Choose a valid message." }, { status: 400, headers });
  }
  if (!body || body.length > 4000) {
    return NextResponse.json({ error: "Messages must contain 1 to 4,000 characters." }, { status: 400, headers });
  }
  try {
    const message = await editChatMessage(session, userId, messageId, body);
    return message
      ? NextResponse.json({ message }, { headers })
      : NextResponse.json({ error: "Message could not be edited." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Message could not be edited right now." }, { status: 503, headers });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to delete messages." }, { status: 401, headers });
  const { userId } = await params;
  if (!/^\d{10}$/.test(userId)) return NextResponse.json({ error: "Enter a valid 10-digit ID." }, { status: 400, headers });
  let payload: unknown;
  try { payload = await request.json(); } catch { return NextResponse.json({ error: "Choose a valid message." }, { status: 400, headers }); }
  if (!payload || typeof payload !== "object") return NextResponse.json({ error: "Choose a valid message." }, { status: 400, headers });
  const values = payload as Record<string, unknown>;
  if (Object.keys(values).some((k) => k !== "messageId") || typeof values.messageId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(values.messageId)) {
    return NextResponse.json({ error: "Choose a valid message." }, { status: 400, headers });
  }
  try {
    const deleted = await deleteChatMessage(session, userId, values.messageId);
    return deleted
      ? NextResponse.json({ deleted: true }, { headers })
      : NextResponse.json({ error: "Message could not be deleted." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Message could not be deleted right now." }, { status: 503, headers });
  }
}
