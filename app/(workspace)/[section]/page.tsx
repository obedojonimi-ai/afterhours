import Link from "next/link";
import { notFound } from "next/navigation";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { FeatureIcon } from "@/components/app-shell";
import { SearchView } from "@/components/search-view";

const sections = {
  home: {
    title: "A little more connected.",
    description: "Your people, conversations, and communities will meet here.",
    eyebrow: "YOUR SPACE",
    icon: "spark",
    emptyTitle: "Your feed is ready for its first hello.",
    emptyDescription: "Posts and stories will appear here when those features are built.",
  },
  chats: {
    title: "Conversations, your way.",
    description: "A calm place for the people you want to keep close.",
    eyebrow: "CHATS",
    icon: "chat",
    emptyTitle: "Your conversations will live here.",
    emptyDescription: "Private messaging is planned for a later development phase.",
  },
  groups: {
    title: "Good things happen together.",
    description: "Shared spaces for friends, teams, and communities.",
    eyebrow: "GROUPS",
    icon: "group",
    emptyTitle: "Your groups will show up here.",
    emptyDescription: "Create a group to start a shared conversation.",
  },
  channels: {
    title: "A signal for your community.",
    description: "Follow updates from the channels you care about.",
    eyebrow: "CHANNELS",
    icon: "broadcast",
    emptyTitle: "Your channels will show up here.",
    emptyDescription: "Create a channel to publish updates for your community.",
  },
  profile: {
    title: "Your corner of the community.",
    description: "Your profile and account settings will be gathered here.",
    eyebrow: "PROFILE",
    icon: "profile",
    emptyTitle: "Your profile will be set up when accounts arrive.",
    emptyDescription: "Profiles, identity, and privacy settings have not been implemented yet.",
  },
  search: {
    title: "Find your people.",
    description: "Search will help you discover users, posts, groups, and channels.",
    eyebrow: "SEARCH",
    icon: "search",
    emptyTitle: "Search is part of a later phase.",
    emptyDescription: "User discovery and search results will be connected after account and content features exist.",
  },
  notifications: {
    title: "Stay in the loop.",
    description: "Updates from your chats and communities, all in one place.",
    eyebrow: "NOTIFICATIONS",
    icon: "bell",
    emptyTitle: "You’re all caught up.",
    emptyDescription: "Notifications will appear here once messaging and community features are available.",
  },
} as const;

type SectionKey = keyof typeof sections;

export const instant = false;

export default async function SectionPage({ params }: Readonly<{ params: Promise<{ section: string }> }>) {
  await connection();
  const { section } = await params;
  if (!(section in sections)) notFound();
  if (section === "chats") redirect("/chats");
  const page = sections[section as SectionKey];

  return (
    <>
      <span className="eyebrow">{page.eyebrow}</span>
      <h2 className="page-heading">{page.title}</h2>
      <p className="page-description">{page.description}</p>
      {section === "search" ? (
        <SearchView />
      ) : (
        <>
      {section === "home" && (
        <div className="feed-tabs" aria-label="Feed sections">
          <span className="feed-tab" aria-current="page">For you</span>
          <span className="feed-tab">Following</span>
        </div>
      )}
      <section className="welcome-card" aria-labelledby="welcome-title">
        <span className="eyebrow">A FRESH START</span>
        <h3 id="welcome-title">Make room for the people and conversations that matter.</h3>
        <p>The foundation is here. The platform’s features will be built in small, testable phases.</p>
        <Link className="button button-primary" href={section === "home" ? "/chats" : "/home"}>
          {section === "home" ? "Explore your spaces" : "Back to home"}
        </Link>
      </section>
      <section className="empty-card" aria-label={page.emptyTitle}>
        <div className="empty-content">
          <span className="empty-mark"><FeatureIcon name={page.icon} /></span>
          <h3>{page.emptyTitle}</h3>
          <p>{page.emptyDescription}</p>
          <span className="phase-label"><span className="phase-dot" /> Foundation phase</span>
        </div>
      </section>
        </>
      )}
    </>
  );
}
