import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionCookieName, reportSocialPost } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };
const reasons = ["spam", "harassment", "misinformation", "nudity", "violence", "other"] as const;

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  }
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) {
    return NextResponse.json({ error: "Sign in to report posts." }, { status: 401, headers });
  }
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Choose a valid report." }, { status: 400, headers });
  }
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Choose a valid report." }, { status: 400, headers });
  }
  const values = payload as Record<string, unknown>;
  if (Object.keys(values).some((key) => !["postId", "reason", "details"].includes(key))) {
    return NextResponse.json({ error: "Choose a valid report." }, { status: 400, headers });
  }
  const postId = values.postId;
  const reason = values.reason;
  const details = typeof values.details === "string" ? values.details.trim() : "";
  if (typeof postId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(postId)) {
    return NextResponse.json({ error: "Choose a valid post." }, { status: 400, headers });
  }
  if (typeof reason !== "string" || !reasons.includes(reason as (typeof reasons)[number])) {
    return NextResponse.json({ error: "Choose a valid report reason." }, { status: 400, headers });
  }
  if (details.length > 500) {
    return NextResponse.json({ error: "Report details must be 500 characters or fewer." }, { status: 400, headers });
  }
  try {
    const reported = await reportSocialPost(
      session,
      postId,
      reason as (typeof reasons)[number],
      details,
    );
    return reported
      ? NextResponse.json({ reported: true }, { status: 201, headers })
      : NextResponse.json({ error: "This post could not be reported." }, { status: 404, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) {
      return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    }
    return NextResponse.json({ error: "The report could not be submitted." }, { status: 503, headers });
  }
}
