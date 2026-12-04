import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { CommunityRoom } from "@/components/community-hub";
import { getSessionCookieName, getUserProfile, listCommunityMembers, listCommunityMessages } from "@/lib/appwrite/server";

export default async function ChannelPage({ params }: { params: Promise<{ communityId: string }> }) {
  const { communityId } = await params;
  if (!/^\d{10}$/.test(communityId)) notFound();
  const session = (await cookies()).get(getSessionCookieName())?.value;
  const user = session ? await getUserProfile(session) : null;
  if (!user) notFound();
  const [initialMessages, initialMembers] = session ? await Promise.all([
    listCommunityMessages(session, "channel", communityId).catch(() => null),
    listCommunityMembers(session, "channel", communityId).catch(() => null),
  ]) : [null, null];
  if (initialMessages === null) notFound();
  if (initialMembers === null) notFound();
  return <><span className="eyebrow">CHANNELS</span><h2 className="page-heading">Your channel.</h2><p className="page-description">Only channel owners and administrators can publish updates.</p><CommunityRoom kind="channel" communityId={communityId} ownUserId={user.id} initialMessages={initialMessages} initialMembers={initialMembers} /></>;
}
