import { cookies } from "next/headers";
import { CommunityHub } from "@/components/community-hub";
import { getSessionCookieName, listCommunities } from "@/lib/appwrite/server";

export default async function ChannelsPage() {
  const session = (await cookies()).get(getSessionCookieName())?.value;
  const initialCommunities = session ? await listCommunities(session, "channel").catch(() => []) : [];
  return <><span className="eyebrow">CHANNELS</span><h2 className="page-heading">A signal for your community.</h2><p className="page-description">Publish updates in a space you manage.</p><CommunityHub kind="channel" initialCommunities={initialCommunities ?? []} /></>;
}
