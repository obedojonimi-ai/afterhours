"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { AppUser } from "@/lib/appwrite/server";

export function ProfileEditor({ profile }: Readonly<{ profile: AppUser }>) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [isPrivate, setIsPrivate] = useState(profile.isPrivate);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved(false);
    setPending(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ displayName, bio, isPrivate }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "We could not save your profile.");
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError("Connection failed. Check your internet and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="profile-editor" onSubmit={save}>
      <div className="profile-editor-heading">
        <div>
          <span className="eyebrow">EDIT PROFILE</span>
          <h3>Your details</h3>
        </div>
        <span className="profile-username">@{profile.username}</span>
      </div>

      <label htmlFor="profile-display-name">Display name</label>
      <input
        id="profile-display-name"
        name="displayName"
        autoComplete="name"
        maxLength={80}
        value={displayName}
        onChange={(event) => setDisplayName(event.target.value)}
        required
      />

      <label htmlFor="profile-bio">Bio</label>
      <textarea
        id="profile-bio"
        name="bio"
        rows={3}
        maxLength={160}
        value={bio}
        onChange={(event) => setBio(event.target.value)}
        aria-describedby="profile-bio-count"
      />
      <span id="profile-bio-count" className="profile-editor-hint">{bio.length}/160 characters</span>

      <div className="privacy-setting">
        <div>
          <label htmlFor="profile-private">Private account</label>
          <p>Your account starts private. You can change this at any time.</p>
        </div>
        <input
          id="profile-private"
          type="checkbox"
          checked={isPrivate}
          onChange={(event) => setIsPrivate(event.target.checked)}
        />
      </div>
      <p className="profile-editor-hint privacy-note">This saves your preference. Public profile and discovery pages are still being built.</p>

      {error && <p className="auth-error" role="alert">{error}</p>}
      {saved && <p className="profile-saved" role="status">Profile saved.</p>}
      <button className="button button-primary profile-save" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}
