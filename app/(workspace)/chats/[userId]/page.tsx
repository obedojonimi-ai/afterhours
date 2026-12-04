import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Conversation } from "@/components/conversation";
import { getSessionCookieName, getUserProfile } from "@/lib/appwrite/server";

export const instant = false;

export default async function ConversationPage({ params }: { params: Promise<{ userId: string }> }) {
  await connection();
  const { userId } = await params;
  if (!/^\d{10}$/.test(userId)) notFound();
  const session = (await cookies()).get(getSessionCookieName())?.value;
  const current = session ? await getUserProfile(session) : null;
  if (!current || current.id === userId) notFound();
  return <><span className="eyebrow">PRIVATE MESSAGING</span><h2 className="page-heading">A conversation, just for two.</h2><p className="page-description">Messages show as sent only after the server confirms they are saved.</p><Conversation recipientId={userId} ownUserId={current.id} /></>;
}
