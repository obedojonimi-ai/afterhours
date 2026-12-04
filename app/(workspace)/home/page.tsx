import { cookies } from "next/headers";
import { connection } from "next/server";
import { SocialFeed } from "@/components/social-feed";
import { getSessionCookieName, getUserProfile, listSocialPosts, listStories } from "@/lib/appwrite/server";
import { StoriesStrip } from "@/components/stories-strip";

export const instant = false;

export default async function HomePage() {
  await connection();
  const session = (await cookies()).get(getSessionCookieName())?.value;
  const profile = session ? await getUserProfile(session).catch(() => null) : null;
  const initialPosts = session ? await listSocialPosts(session, "for-you").catch(() => []) : [];
  const initialStories = session ? await listStories(session).catch(() => []) : [];
  return (
    <>
      <span className="eyebrow">YOUR SPACE</span>
      <h2 className="page-heading">A little more connected.</h2>
      <p className="page-description">Ideas, updates, and moments from people in your orbit.</p>
      {profile && <StoriesStrip initialStories={initialStories} ownUserId={profile.id} />}
      <SocialFeed initialPosts={initialPosts ?? []} ownUserId={profile?.id} />
    </>
  );
}
