import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionCookieName, voteOnSocialPoll } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request, { params }: { params: Promise<{ pollId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to vote." }, { status: 401, headers });
  const { pollId } = await params;
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(pollId)) return NextResponse.json({ error: "Choose a valid poll." }, { status: 400, headers });
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Choose a valid poll option." }, { status: 400, headers });
  }
  if (!payload || typeof payload !== "object" || Object.keys(payload).some((key) => key !== "optionIndex")) {
    return NextResponse.json({ error: "Choose a valid poll option." }, { status: 400, headers });
  }
  const optionIndex = (payload as Record<string, unknown>).optionIndex;
  if (typeof optionIndex !== "number" || !Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 5) {
    return NextResponse.json({ error: "Choose a valid poll option." }, { status: 400, headers });
  }
  try {
    const poll = await voteOnSocialPoll(session, pollId, optionIndex);
    return poll
      ? NextResponse.json({ poll }, { headers })
      : NextResponse.json({ error: "Poll or option could not be found." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Your vote could not be recorded." }, { status: 503, headers });
  }
}
