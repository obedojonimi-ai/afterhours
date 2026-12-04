"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import type { AppUser, SocialPost } from "@/lib/appwrite/server";
import { PostText } from "@/components/social-feed";

export function SearchView() {
  const [query, setQuery] = useState(() =>
    typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("q") ?? "",
  );
  const [users, setUsers] = useState<AppUser[]>([]);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const initialQuery = new URLSearchParams(window.location.search).get("q");
    if (!initialQuery) return;
    let active = true;
    queueMicrotask(() => {
      if (active) setLoading(true);
    });
    void (async () => {
      setError("");
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(initialQuery)}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Search failed.");
        if (active) {
          setUsers(data.users ?? []);
          setPosts(data.posts ?? []);
          setSearched(true);
        }
      } catch (reason: unknown) {
        if (active) setError(reason instanceof Error ? reason.message : "Search failed.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  async function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = query.trim();
    if (!q || loading) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Search failed.");
      setUsers(data.users ?? []);
      setPosts(data.posts ?? []);
      setSearched(true);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Search failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="search-view">
      <form className="social-composer" onSubmit={onSearch}>
        <label htmlFor="search-query">Search people or posts</label>
        <input
          id="search-query"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={60}
          placeholder="Enter a 10-digit ID, username, or topic…"
        />
        <div>
          <small>Private accounts are only discoverable by exact 10-digit ID if you already share a chat.</small>
          <button className="primary-button" disabled={loading || !query.trim()}>
            {loading ? "Searching…" : "Search"}
          </button>
        </div>
      </form>
      {error && <p className="chat-error" role="alert">{error}</p>}
      {searched && !loading && users.length === 0 && posts.length === 0 && (
        <p className="chat-empty">No matching accounts or posts found.</p>
      )}
      {users.length > 0 && (
        <section aria-label="Matching accounts">
          <h3>Accounts</h3>
          <ul className="chat-list">
            {users.map((u) => (
              <li className="chat-item" key={u.id}>
                <div>
                  <strong>{u.displayName}</strong>
                  <span>@{u.username} · {u.id}</span>
                </div>
                <Link className="text-button" href={`/chats/${u.id}`}>Message</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {posts.length > 0 && (
        <section aria-label="Matching posts">
          <h3>Posts</h3>
          <div className="social-post-list">
            {posts.map((p) => (
              <article className="social-post" key={p.id}>
                <div className="social-post-header">
                  <div>
                    <strong>{p.displayName}</strong>
                    <small>@{p.username} · {new Date(p.createdAt).toLocaleDateString()}</small>
                  </div>
                </div>
                <PostText text={p.body} />
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
