"use client";

import { useEffect, useState } from "react";

type FollowRequest = {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
};

export function FollowRequests() {
  const [requests, setRequests] = useState<FollowRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/social/requests", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Follow requests could not be loaded.");
        if (active) setRequests(data.requests ?? []);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Follow requests could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function respond(followerId: string, accept: boolean) {
    if (busyId) return;
    setBusyId(followerId);
    setError("");
    try {
      const response = await fetch("/api/social/requests", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ followerId, accept }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update follow request.");
      setRequests((current) => current.filter((r) => r.id !== followerId));
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not update follow request.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="profile-editor" aria-labelledby="follow-requests-heading">
      <div className="profile-editor-header">
        <div>
          <h3 id="follow-requests-heading">Follow requests</h3>
          <p className="field-hint">Approve or decline people who want to follow your private account.</p>
        </div>
      </div>
      {error && <p className="chat-error" role="alert">{error}</p>}
      {loading ? (
        <p className="chat-empty">Loading follow requests…</p>
      ) : requests.length === 0 ? (
        <p className="chat-empty">No pending follow requests.</p>
      ) : (
        <ul className="chat-list">
          {requests.map((req) => (
            <li className="chat-item" key={req.id}>
              <div>
                <strong>{req.displayName}</strong>
                <span>@{req.username} · {req.id}</span>
              </div>
              <div>
                <button className="text-button" type="button" onClick={() => respond(req.id, true)} disabled={busyId === req.id}>
                  Accept
                </button>
                {" · "}
                <button className="text-button" type="button" onClick={() => respond(req.id, false)} disabled={busyId === req.id}>
                  Decline
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
