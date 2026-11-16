import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { collection, config, dbRequest, verifyJwt } from "@/lib/appwrite";

type Profile = Record<string, unknown> & { $id: string };
const bucket = "afterhours-media";

export async function GET(request: NextRequest) {
  const jwt = (await cookies()).get("anon_session")?.value;
  if (!jwt) return NextResponse.json({ error: "Sign in to view this image." }, { status: 401 });

  try {
    const user = await verifyJwt(jwt);
    const fileId = request.nextUrl.searchParams.get("file") || "";
    if (!/^[a-zA-Z0-9._-]{1,36}$/.test(fileId)) {
      return NextResponse.json({ error: "Image not found." }, { status: 404 });
    }

    const profile = await dbRequest<Profile>(`${collection("profiles")}/${user.$id}`);
    if (profile.avatarImage !== fileId && profile.chatBackground !== fileId) {
      return NextResponse.json({ error: "Image not found." }, { status: 404 });
    }

    const { endpoint, project, key } = config();
    const image = await fetch(`${endpoint}/storage/buckets/${bucket}/files/${encodeURIComponent(fileId)}/view`, {
      headers: { "X-Appwrite-Project": project, "X-Appwrite-Key": key },
      cache: "no-store",
    });
    if (!image.ok) {
      return NextResponse.json({ error: "Couldn't load the image." }, { status: image.status === 404 ? 404 : 502 });
    }

    return new Response(image.body, {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Couldn't load the image.";
    return NextResponse.json({ error: message }, { status: message.includes("session has expired") ? 401 : 502 });
  }
}
