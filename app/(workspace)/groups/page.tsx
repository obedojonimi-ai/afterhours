import { cookies } from "next/headers";
import { CommunityHub } from "@/components/community-hub";
import { getSessionCookieName, listCommunities } from "@/lib/appwrite/server";

export default async function GroupsPage() {
  const session = (await cookies()).get(getSessionCookieName())?.value;
  const initialCommunities = session ? await listCommunities(session, "group").catch(() => []) : [];
  return <><span className="eyebrow">GROUPS</span><h2 className="page-heading">Good things happen together.</h2><p className="page-description">Create a space for your people and keep the conversation moving.</p><CommunityHub kind="group" initialCommunities={initialCommunities ?? []} /></>;
}
