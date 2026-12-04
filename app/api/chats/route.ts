import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { findChatRecipient, getSessionCookieName, listRecentChats, sendChatMessage } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

async function sessionSecret() {
  return (await cookies()).get(getSessionCookieName())?.value;
}

export async function GET(request: Request) {
  const session = await sessionSecret();
  if (!session) return NextResponse.json({ error: "Sign in to view your chats." }, { status: 401, headers });
  const recipientId = new URL(request.url).searchParams.get("userId");
  try {
    if (recipientId !== null) {
      if (!/^\d{10}$/.test(recipientId)) return NextResponse.json({ error: "Enter a valid 10-digit ID." }, { status: 400, headers });
      const user = await findChatRecipient(session, recipientId);
      return user
        ? NextResponse.json({ user }, { headers })
        : NextResponse.json({ error: "That account is unavailable." }, { status: 404, headers });
    }
    const chats = await listRecentChats(session);
    return chats ? NextResponse.json({ chats }, { headers }) : NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Chats are unavailable right now." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 8192) return NextResponse.json({ error: "The message is too large." }, { status: 413, headers });
  const session = await sessionSecret();
  if (!session) return NextResponse.json({ error: "Sign in to send a message." }, { status: 401, headers });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Enter a valid message." }, { status: 400, headers }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Enter a valid message." }, { status: 400, headers });
  const values = body as Record<string, unknown>;
  if (Object.keys(values).some((key) => !["recipientId", "body", "operationId", "media"].includes(key))) {
    return NextResponse.json({ error: "The message could not be submitted." }, { status: 400, headers });
  }
  const recipientId = values.recipientId;
  const message = typeof values.body === "string" ? values.body.trim() : "";
  const operationId = values.operationId;
  if (typeof recipientId !== "string" || !/^\d{10}$/.test(recipientId)) return NextResponse.json({ error: "Choose a valid recipient." }, { status: 400, headers });
  if (message.length > 4000) return NextResponse.json({ error: "Messages must contain 1 to 4,000 characters." }, { status: 400, headers });
  if (typeof operationId !== "string" || !/^[a-f0-9-]{36}$/i.test(operationId)) return NextResponse.json({ error: "The message could not be submitted." }, { status: 400, headers });
  let media: { id: string; name: string; mime: string; size: number } | undefined;
  if (values.media !== undefined) {
    if (!values.media || typeof values.media !== "object") return NextResponse.json({ error: "Choose a valid attachment." }, { status: 400, headers });
    const attachment = values.media as Record<string, unknown>;
    if (Object.keys(attachment).some((key) => !["id", "name", "mime", "size"].includes(key))) {
      return NextResponse.json({ error: "Choose a valid attachment." }, { status: 400, headers });
    }
    if (typeof attachment.id !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(attachment.id)
      || typeof attachment.name !== "string" || attachment.name.length < 1 || attachment.name.length > 255
      || typeof attachment.mime !== "string" || attachment.mime.length > 255
      || typeof attachment.size !== "number" || !Number.isFinite(attachment.size) || attachment.size <= 0 || attachment.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "Choose a valid attachment." }, { status: 400, headers });
    }
    media = { id: attachment.id, name: attachment.name, mime: attachment.mime, size: attachment.size };
  }
  if (!message && !media) return NextResponse.json({ error: "Enter a message or attach a file." }, { status: 400, headers });
  try {
    const result = await sendChatMessage(session, recipientId, message, operationId, media);
    return result
      ? NextResponse.json({ message: result }, { status: 200, headers })
      : NextResponse.json({ error: "That conversation is unavailable." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "The message could not be sent. Try again when connected." }, { status: 503, headers });
  }
}
