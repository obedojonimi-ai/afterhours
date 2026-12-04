"use client";

import { useEffect, useState } from "react";

type BlockedUser = {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
};

export function BlockedUsers() {
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/blocks", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Blocked accounts could not be loaded.");
        if (active) setBlockedUsers(data.blockedUsers ?? []);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Blocked accounts could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function unblock(userId: string) {
    if (busyId) return;
    setBusyId(userId);
    setError("");
    try {
      const response = await fetch("/api/blocks", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The account could not be unblocked.");
      setBlockedUsers((current) => current.filter((user) => user.id !== userId));
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "The account could not be unblocked.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="profile-editor" aria-labelledby="blocked-accounts-heading">
      <div className="profile-editor-header">
        <div>
          <h3 id="blocked-accounts-heading">Blocked accounts</h3>
          <p className="field-hint">Blocked accounts cannot message you or view your chat availability.</p>
        </div>
      </div>
      {error && <p className="chat-error" role="alert">{error}</p>}
      {loading ? (
        <p className="chat-empty">Loading blocked accounts…</p>
      ) : blockedUsers.length === 0 ? (
        <p className="chat-empty">You have not blocked any accounts.</p>
      ) : (
        <ul className="chat-list">
          {blockedUsers.map((user) => (
            <li className="chat-item" key={user.id}>
              <div>
                <strong>{user.displayName}</strong>
                <span>@{user.username} · {user.id}</span>
              </div>
              <button
                className="text-button"
                type="button"
                onClick={() => unblock(user.id)}
                disabled={busyId === user.id}
              >
                {busyId === user.id ? "Unblocking…" : "Unblock"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
