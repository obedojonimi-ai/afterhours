"use client";

import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";
import type { Story } from "@/lib/appwrite/server";

export function StoriesStrip({
  initialStories,
  ownUserId,
}: Readonly<{ initialStories: Story[]; ownUserId: string }>) {
  const [stories, setStories] = useState(initialStories);
  const [file, setFile] = useState<File | null>(null);
  const [audience, setAudience] = useState<"everyone" | "followers">("everyone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!navigator.onLine) return;
    const refresh = async () => {
      try {
        const response = await fetch("/api/stories", { credentials: "same-origin", cache: "no-store" });
        const data = await response.json();
        if (response.ok) setStories(data.stories);
        } catch {
        // Keep the last loaded stories when refresh fails.
      }
    };
    void refresh();
  }, []);

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("audience", audience);
      const response = await fetch("/api/stories", {
        method: "POST",
        credentials: "same-origin",
        body: form,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The story could not be published.");
      setStories((current) => [data.story, ...current.filter((story) => story.ownerId !== ownUserId)]);
      setFile(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The story could not be published.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(storyId: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/stories", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storyId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The story could not be deleted.");
      setStories((current) => current.filter((story) => story.id !== storyId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The story could not be deleted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="stories-strip" aria-label="Stories">
      <div className="stories-heading">
        <h3>Stories</h3>
        <form className="story-publish" onSubmit={publish}>
          <label htmlFor="story-file" className="text-button">Add story</label>
          <input
            id="story-file"
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          {file && (
            <>
              <select
                aria-label="Story audience"
                value={audience}
                onChange={(event) => setAudience(event.target.value as "everyone" | "followers")}
              >
                <option value="everyone">Everyone</option>
                <option value="followers">Followers</option>
              </select>
              <button className="text-button" type="submit" disabled={busy}>{busy ? "Publishing…" : "Publish"}</button>
              <button className="text-button" type="button" onClick={() => setFile(null)} disabled={busy}>Cancel</button>
            </>
          )}
        </form>
      </div>
      {error && <p className="chat-error" role="alert">{error}</p>}
      {stories.length === 0 ? (
        <p className="chat-empty">No active stories yet.</p>
      ) : (
        <div className="story-list">
          {stories.map((story) => (
            <article className="story-card" key={story.id}>
              {story.mediaMime.startsWith("video/") ? (
                <video src={`/api/media/${encodeURIComponent(story.mediaId)}`} muted controls preload="metadata" />
              ) : (
                <Image
                  src={`/api/media/${encodeURIComponent(story.mediaId)}`}
                  alt={`${story.displayName}'s story`}
                  width={300}
                  height={180}
                  unoptimized
                />
              )}
              <div>
                <strong>{story.ownerId === ownUserId ? "Your story" : story.displayName}</strong>
                <small>@{story.username} · {story.audience}</small>
                {story.ownerId === ownUserId && (
                  <button className="text-button" type="button" onClick={() => void remove(story.id)} disabled={busy}>Delete</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
