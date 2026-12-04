import { cookies } from "next/headers";
import { connection } from "next/server";
import { getSessionCookieName, getUserProfile } from "@/lib/appwrite/server";
import { ProfileEditor } from "@/components/profile-editor";
import { BlockedUsers } from "@/components/blocked-users";
import { FollowRequests } from "@/components/follow-requests";
import { ShareProfileActions } from "@/components/share-profile-actions";
import { ProfilePosts } from "@/components/profile-posts";

export const instant = false;

export default async function ProfilePage() {
  await connection();
  const sessionSecret = (await cookies()).get(getSessionCookieName())?.value;
  const profile = sessionSecret ? await getUserProfile(sessionSecret) : null;

  return (
    <>
      <span className="eyebrow">YOUR PROFILE</span>
      <h2 className="page-heading">Your account, in one place.</h2>
      <p className="page-description">Edit your profile details and choose your account privacy setting.</p>
      {profile && (
        <section className="profile-card" aria-labelledby="profile-name">
          <div className="profile-avatar" aria-hidden="true">{profile.displayName.slice(0, 1).toUpperCase()}</div>
          <div className="profile-details">
            <h3 id="profile-name">{profile.displayName}</h3>
            <p>@{profile.username}</p>
            {profile.bio && <p className="profile-bio">{profile.bio}</p>}
            <span className="profile-id-label">YOUR 10-DIGIT ID</span>
            <strong className="profile-id">{profile.id}</strong>
            <ShareProfileActions userId={profile.id} />
          </div>
        </section>
      )}
      {profile && <ProfileEditor profile={profile} />}
      {profile && <FollowRequests />}
      {profile && <BlockedUsers />}
      {profile && <ProfilePosts />}
      <p className="profile-future-note">Your username and 10-digit ID are fixed and cannot be changed.</p>
    </>
  );
}
