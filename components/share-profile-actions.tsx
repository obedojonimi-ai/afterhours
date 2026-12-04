"use client";

import { useState } from "react";

export function ShareProfileActions({ userId }: Readonly<{ userId: string }>) {
  const [status, setStatus] = useState("");

  async function copyId() {
    try {
      await navigator.clipboard.writeText(userId);
      setStatus("10-digit ID copied.");
    } catch {
      setStatus("Could not copy ID.");
    }
  }

  async function shareInvite() {
    const url = typeof window !== "undefined" ? window.location.origin : "";
    if (!url) return;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Join me on the platform",
          text: `Connect with me using my 10-digit ID: ${userId}`,
          url,
        });
        setStatus("Shared.");
        return;
      } catch {
        // Fall back to clipboard if user cancels or share fails
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Invitation link copied.");
    } catch {
      setStatus("Could not copy invitation link.");
    }
  }

  return (
    <div className="profile-share-actions">
      <button className="text-button" type="button" onClick={copyId}>Copy 10-digit ID</button>
      {" · "}
      <button className="text-button" type="button" onClick={shareInvite}>Share invite link</button>
      {status && <small className="field-hint"> · {status}</small>}
    </div>
  );
}
