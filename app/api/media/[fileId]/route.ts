import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getMediaFileResponse, getSessionCookieName } from "@/lib/appwrite/server";
import { getErrorStatus } from "@/lib/auth/request";

const errorHeaders = { "Cache-Control": "no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const session = (await cookies()).get(getSessionCookieName())?.value;
  if (!session) {
    return NextResponse.json({ error: "Sign in to view media." }, { status: 401, headers: errorHeaders });
  }
  const { fileId } = await params;
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(fileId)) {
    return NextResponse.json({ error: "Invalid media ID." }, { status: 400, headers: errorHeaders });
  }
  try {
    const upstream = await getMediaFileResponse(session, fileId);
    if (!upstream || !upstream.body) {
      return NextResponse.json({ error: "Media not found." }, { status: 404, headers: errorHeaders });
    }
    const contentType = upstream.headers.get("content-type") || "application/octet-stream";
    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (getErrorStatus(error) === 401) {
      return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401, headers: errorHeaders });
    }
    return NextResponse.json({ error: "Media could not be loaded." }, { status: 503, headers: errorHeaders });
  }
}
