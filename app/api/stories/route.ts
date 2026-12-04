import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createStory, deleteStory, getSessionCookieName, listStories, uploadMediaFile } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to view stories." }, { status: 401, headers });
  try {
    const stories = await listStories(session);
    return NextResponse.json({ stories }, { headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Stories are unavailable right now." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to publish a story." }, { status: 401, headers });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose a valid story file." }, { status: 400, headers });
  }
  const file = form.get("file");
  const audience = form.get("audience");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a photo or video." }, { status: 400, headers });
  if (audience !== "everyone" && audience !== "followers") return NextResponse.json({ error: "Choose a valid story audience." }, { status: 400, headers });
  if (!/^image\/(jpeg|png|webp|gif)$|^video\/(mp4|webm)$/.test(file.type)) {
    return NextResponse.json({ error: "Stories support JPEG, PNG, WebP, GIF, MP4, and WebM files." }, { status: 415, headers });
  }
  try {
    const media = await uploadMediaFile(session, file);
    if (!media) return NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers });
    const story = await createStory(session, media, audience);
    return story
      ? NextResponse.json({ story }, { status: 201, headers })
      : NextResponse.json({ error: "Your story could not be published." }, { status: 503, headers });
  } catch (error) {
    const status = getErrorStatus(error);
    if (status === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    if (status === 413 || status === 415) return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid story file." }, { status, headers });
    return NextResponse.json({ error: "Your story could not be published." }, { status: 503, headers });
  }
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) return NextResponse.json({ error: "Sign in to delete a story." }, { status: 401, headers });
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Choose a valid story." }, { status: 400, headers });
  }
  if (!payload || typeof payload !== "object" || Object.keys(payload).some((key) => key !== "storyId")) {
    return NextResponse.json({ error: "Choose a valid story." }, { status: 400, headers });
  }
  const storyId = (payload as Record<string, unknown>).storyId;
  if (typeof storyId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(storyId)) {
    return NextResponse.json({ error: "Choose a valid story." }, { status: 400, headers });
  }
  try {
    const deleted = await deleteStory(session, storyId);
    return deleted
      ? NextResponse.json({ deleted: true }, { headers })
      : NextResponse.json({ error: "Story could not be deleted." }, { status: 403, headers });
  } catch (error) {
    if (getErrorStatus(error) === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    return NextResponse.json({ error: "Story could not be deleted." }, { status: 503, headers });
  }
}
