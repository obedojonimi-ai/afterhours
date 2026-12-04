import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { CommunityRoom } from "@/components/community-hub";
import { getSessionCookieName, getUserProfile, listCommunityMembers, listCommunityMessages } from "@/lib/appwrite/server";

export default async function GroupPage({ params }: { params: Promise<{ communityId: string }> }) {
  const { communityId } = await params;
  if (!/^\d{10}$/.test(communityId)) notFound();
  const session = (await cookies()).get(getSessionCookieName())?.value;
  const user = session ? await getUserProfile(session) : null;
  if (!user) notFound();
  const [initialMessages, initialMembers] = session ? await Promise.all([
    listCommunityMessages(session, "group", communityId).catch(() => null),
    listCommunityMembers(session, "group", communityId).catch(() => null),
  ]) : [null, null];
  if (initialMessages === null) notFound();
  if (initialMembers === null) notFound();
  return <><span className="eyebrow">GROUPS</span><h2 className="page-heading">Your group space.</h2><p className="page-description">Member access is checked by the server.</p><CommunityRoom kind="group" communityId={communityId} ownUserId={user.id} initialMessages={initialMessages} initialMembers={initialMembers} /></>;
}
