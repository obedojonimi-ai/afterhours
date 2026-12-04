import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionCookieName, uploadMediaFile } from "@/lib/appwrite/server";
import { getErrorStatus, isSameOriginRequest } from "@/lib/auth/request";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request could not be verified." }, { status: 403, headers });
  }
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) {
    return NextResponse.json({ error: "Sign in to upload media." }, { status: 401, headers });
  }
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Upload a valid file." }, { status: 400, headers });
  }
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose a file to upload." }, { status: 400, headers });
  }
  try {
    const uploaded = await uploadMediaFile(session, file);
    return uploaded
      ? NextResponse.json({ file: uploaded }, { status: 201, headers })
      : NextResponse.json({ error: "Your profile could not be found." }, { status: 404, headers });
  } catch (error) {
    const status = getErrorStatus(error);
    if (status === 401) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers });
    if (status === 400) {
      return NextResponse.json({
        error: error instanceof Error ? error.message : "The file content is not allowed.",
      }, { status: 400, headers });
    }
    if (status === 413 || status === 415) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid file." }, { status, headers });
    }
    console.error("Media upload failed", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Media upload is unavailable right now.",
    }, { status: 503, headers });
  }
}
