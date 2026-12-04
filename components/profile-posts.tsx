"use client";

import { useEffect, useState } from "react";
import type { SocialPost } from "@/lib/appwrite/server";
import { PostText } from "@/components/social-feed";

export function ProfilePosts() {
  const [tab, setTab] = useState<"posts" | "saved">("posts");
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      setError("");
      try {
        const response = await fetch(tab === "posts" ? "/api/profile" : "/api/social/bookmarks", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Posts could not be loaded.");
        if (active) setPosts(tab === "posts" ? data.posts ?? [] : data.posts ?? []);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Posts could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [tab]);

  return (
    <section className="profile-post-history" aria-label="Profile posts">
      <div className="profile-post-tabs">
        <button type="button" className="feed-tab" aria-current={tab === "posts" ? "page" : undefined} onClick={() => { setLoading(true); setTab("posts"); }}>My posts</button>
        <button type="button" className="feed-tab" aria-current={tab === "saved" ? "page" : undefined} onClick={() => { setLoading(true); setTab("saved"); }}>Saved</button>
      </div>
      {error && <p className="chat-error" role="alert">{error}</p>}
      {loading ? (
        <p className="chat-empty">Loading posts…</p>
      ) : posts.length === 0 ? (
        <p className="chat-empty">{tab === "posts" ? "You have not published any posts yet." : "You have not saved any posts yet."}</p>
      ) : (
        <div className="social-post-list">
          {posts.map((post) => (
            <article className="social-post" key={post.id}>
              <div className="social-post-header">
                <div>
                  <strong>{post.displayName}</strong>
                  <small>@{post.username}</small>
                </div>
              </div>
              {post.postType !== "repost" && <PostText text={post.body} />}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
