"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { getCachedInbox, saveCachedInbox } from "@/lib/offline/db";
import { ChatListSkeleton } from "@/components/skeletons";

type Chat = {
  user: { id: string; username: string; displayName: string };
  lastMessage: { body: string; createdAt: string; senderId: string };
};

export function ChatInbox() {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [chats, setChats] = useState<Chat[]>([]);
  const [busy, setBusy] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      const cached = await getCachedInbox();
      if (active && cached.length > 0) {
        setChats(cached);
        setBusy(false);
      }
      if (!navigator.onLine) {
        if (active) setBusy(false);
        return;
      }
      try {
        const response = await fetch("/api/chats", { credentials: "same-origin", cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Chats are unavailable right now.");
        await saveCachedInbox(data.chats);
        if (active) setChats(data.chats);
      } catch (reason: unknown) {
        if (active && cached.length === 0) {
          setError(reason instanceof Error ? reason.message : "Chats are unavailable right now.");
        }
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => { active = false; };
  }, []);

  function refreshChats() {
    setBusy(true);
    setError("");
    void fetch("/api/chats", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Chats are unavailable right now.");
        setChats(data.chats);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Chats are unavailable right now."))
      .finally(() => setBusy(false));
  }

  async function startChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearching(true);
    setError("");
    try {
      const response = await fetch(`/api/chats?userId=${encodeURIComponent(userId)}`, { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "That account is unavailable.");
      router.push(`/chats/${data.user.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That account is unavailable.");
      setSearching(false);
    }
  }

  return (
    <div className="chat-inbox">
      <form className="chat-search-form" onSubmit={startChat}>
        <label htmlFor="recipient-id">Start a private chat</label>
        <p>Enter the person’s full 10-digit account ID.</p>
        <div className="chat-search-row">
          <input id="recipient-id" inputMode="numeric" autoComplete="off" maxLength={10} pattern="[0-9]{10}" required value={userId} onChange={(event) => setUserId(event.target.value.replace(/\D/g, ""))} placeholder="10-digit ID" />
          <button className="primary-button" disabled={searching || userId.length !== 10}>{searching ? "Checking…" : "Open chat"}</button>
        </div>
      </form>
      {error && <p className="chat-error" role="alert">{error}</p>}
      <div className="chat-list-heading"><h3>Recent chats</h3><button className="text-button" type="button" onClick={refreshChats} disabled={busy}>{busy ? "Refreshing…" : "Refresh"}</button></div>
      {busy && chats.length === 0 ? <ChatListSkeleton /> : chats.length === 0 ? <p className="chat-empty">Your conversations will appear here. Start one using an account ID.</p> : (
        <div className="chat-list">
          {chats.map((chat) => <Link className="chat-list-item" key={chat.user.id} href={`/chats/${chat.user.id}`}>
            <span className="chat-avatar" aria-hidden="true">{chat.user.displayName.slice(0, 1).toUpperCase()}</span>
            <span className="chat-list-copy"><strong>{chat.user.displayName}</strong><small>@{chat.user.username} · {chat.lastMessage.senderId === chat.user.id ? "Them: " : "You: "}{chat.lastMessage.body}</small></span>
            <time dateTime={chat.lastMessage.createdAt}>{new Date(chat.lastMessage.createdAt).toLocaleDateString()}</time>
          </Link>)}
        </div>
      )}
    </div>
  );
}
