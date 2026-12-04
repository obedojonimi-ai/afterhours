"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  enqueueOutboxMessage,
  flushOutboxForChat,
  getCachedConversation,
  getDraft,
  OutboxMessage,
  resetOutboxPending,
  saveCachedConversation,
  saveDraft,
} from "@/lib/offline/db";
import { MessageListSkeleton } from "@/components/skeletons";

type ChatMessage = { id: string; senderId: string; body: string; mediaId?: string; mediaName?: string; mediaMime?: string; mediaSize?: number; createdAt: string };
type Recipient = { id: string; username: string; displayName: string };

export function Conversation({ recipientId, ownUserId }: Readonly<{ recipientId: string; ownUserId: string }>) {
  const router = useRouter();
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [outbox, setOutbox] = useState<OutboxMessage[]>([]);
  const [body, setBody] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(true);
  const [sending, setSending] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState("");
  const [online, setOnline] = useState(true);

  const syncOutbox = useCallback(async () => {
    if (!navigator.onLine) return;
    await flushOutboxForChat(ownUserId, recipientId);
    const cached = await getCachedConversation(ownUserId, recipientId);
    setMessages(cached.messages);
    setOutbox(cached.outbox);
  }, [ownUserId, recipientId]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [cached, draft] = await Promise.all([
        getCachedConversation(ownUserId, recipientId),
        getDraft(`chat:${ownUserId}:${recipientId}`),
      ]);
      if (active && draft) setBody(draft);
      if (active && (cached.recipient || cached.messages.length > 0 || cached.outbox.length > 0)) {
        if (cached.recipient) setRecipient(cached.recipient);
        setMessages(cached.messages);
        setOutbox(cached.outbox);
        setBusy(false);
      }
      if (!navigator.onLine) {
        if (active) setBusy(false);
        return;
      }
      try {
        const [recipientResponse, messageResponse] = await Promise.all([
          fetch(`/api/chats?userId=${encodeURIComponent(recipientId)}`, { credentials: "same-origin", cache: "no-store" }),
          fetch(`/api/chats/${encodeURIComponent(recipientId)}`, { credentials: "same-origin", cache: "no-store" }),
        ]);
        const [recipientData, messageData] = await Promise.all([recipientResponse.json(), messageResponse.json()]);
        if (!recipientResponse.ok) throw new Error(recipientData.error || "This account is unavailable.");
        if (!messageResponse.ok) throw new Error(messageData.error || "Messages could not be loaded.");
        await saveCachedConversation(ownUserId, recipientData.user, messageData.messages);
        await flushOutboxForChat(ownUserId, recipientId);
        const updated = await getCachedConversation(ownUserId, recipientId);
        if (active) {
          setRecipient(updated.recipient ?? recipientData.user);
          setMessages(updated.messages);
          setOutbox(updated.outbox);
          setError("");
        }
      } catch (reason: unknown) {
        if (active && cached.messages.length === 0) {
          setError(reason instanceof Error ? reason.message : "Messages could not be loaded.");
        }
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => { active = false; };
  }, [ownUserId, recipientId]);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      void syncOutbox();
    };
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [syncOutbox]);

  useEffect(() => {
    if (!online || !recipient) return;
    let active = true;
    const poll = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      try {
        const response = await fetch(`/api/chats/${encodeURIComponent(recipientId)}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = await response.json();
        if (!active || !Array.isArray(data.messages)) return;
        await saveCachedConversation(ownUserId, recipient, data.messages);
        if (active) setMessages(data.messages);
      } catch {
        // Ignore transient background poll errors
      }
    };
    const timer = window.setInterval(() => { void poll(); }, 4000);
    const onVisibility = () => { if (document.visibilityState === "visible") void poll(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [online, ownUserId, recipient, recipientId]);

  function refreshMessages() {
    setBusy(true);
    setError("");
    void Promise.all([
      fetch(`/api/chats?userId=${encodeURIComponent(recipientId)}`, { credentials: "same-origin", cache: "no-store" }),
      fetch(`/api/chats/${encodeURIComponent(recipientId)}`, { credentials: "same-origin", cache: "no-store" }),
    ]).then(async ([recipientResponse, messageResponse]) => {
      const [recipientData, messageData] = await Promise.all([recipientResponse.json(), messageResponse.json()]);
      if (!recipientResponse.ok) throw new Error(recipientData.error || "This account is unavailable.");
      if (!messageResponse.ok) throw new Error(messageData.error || "Messages could not be loaded.");
      setRecipient(recipientData.user);
      setMessages(messageData.messages);
    }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Messages could not be loaded."))
      .finally(() => setBusy(false));
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const messageBody = body.trim();
    if ((!messageBody && !selectedFile) || sending) return;
    if (!navigator.onLine) {
      if (selectedFile) {
        setError("Attachments must be uploaded while online.");
        return;
      }
      const queued = await enqueueOutboxMessage(ownUserId, recipientId, messageBody);
      if (queued) {
        setOutbox((current) => [...current, queued]);
        setBody("");
        setError("");
      }
      return;
    }
    setSending(true);
    setError("");
    let media: { id: string; name: string; mime: string; size: number } | undefined;
    try {
      if (selectedFile) {
        const form = new FormData();
        form.append("file", selectedFile);
        const uploadResponse = await fetch("/api/media", {
          method: "POST",
          credentials: "same-origin",
          body: form,
        });
        const uploadData = await uploadResponse.json();
        if (!uploadResponse.ok) throw new Error(uploadData.error || "The attachment could not be uploaded.");
        media = {
          id: uploadData.file.id,
          name: uploadData.file.name,
          mime: uploadData.file.mimeType,
          size: uploadData.file.size,
        };
      }
      const response = await fetch("/api/chats", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId, body: messageBody, operationId: crypto.randomUUID(), ...(media ? { media } : {}) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Message could not be sent.");
      setMessages((current) => current.some((message) => message.id === data.message.id) ? current : [...current, data.message]);
      setBody("");
      setSelectedFile(null);
      void saveDraft(`chat:${ownUserId}:${recipientId}`, "");
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Message could not be sent.");
    } finally {
      setSending(false);
    }
  }

  async function retryOutboxItem(operationId: string) {
    await resetOutboxPending(operationId);
    await syncOutbox();
  }

  async function saveEdit(messageId: string) {
    const trimmed = editBody.trim();
    if (!trimmed || mutatingId || !online) return;
    setMutatingId(messageId);
    setError("");
    try {
      const response = await fetch(`/api/chats/${encodeURIComponent(recipientId)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, body: trimmed }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Message could not be edited.");
      const next = messages.map((m) => (m.id === messageId ? data.message : m));
      setMessages(next);
      if (recipient) await saveCachedConversation(ownUserId, recipient, next);
      setEditingId(null);
      setEditBody("");
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Message could not be edited.");
    } finally {
      setMutatingId(null);
    }
  }

  async function deleteMessage(messageId: string) {
    if (mutatingId || !online) return;
    setMutatingId(messageId);
    setError("");
    try {
      const response = await fetch(`/api/chats/${encodeURIComponent(recipientId)}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Message could not be deleted.");
      const next = messages.filter((m) => m.id !== messageId);
      setMessages(next);
      if (recipient) await saveCachedConversation(ownUserId, recipient, next);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Message could not be deleted.");
    } finally {
      setMutatingId(null);
    }
  }

  async function loadOlderMessages() {
    if (loadingOlder || !online || !recipient || messages.length === 0) return;
    setLoadingOlder(true);
    setError("");
    try {
      const oldest = messages[0].createdAt;
      const response = await fetch(
        `/api/chats/${encodeURIComponent(recipientId)}?before=${encodeURIComponent(oldest)}&limit=50`,
        { credentials: "same-origin", cache: "no-store" },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Older messages could not be loaded.");
      const older: ChatMessage[] = Array.isArray(data.messages) ? data.messages : [];
      if (older.length < 50) setHasMore(false);
      if (older.length > 0) {
        const merged = [...older.filter((o) => !messages.some((m) => m.id === o.id)), ...messages];
        setMessages(merged);
        await saveCachedConversation(ownUserId, recipient, merged);
      }
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Older messages could not be loaded.");
    } finally {
      setLoadingOlder(false);
    }
  }

  async function blockRecipient() {
    if (!recipient || blocking || !online) return;
    setBlocking(true);
    setError("");
    try {
      const response = await fetch("/api/blocks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: recipient.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The account could not be blocked.");
      router.push("/chats");
      router.refresh();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "The account could not be blocked.");
      setBlocking(false);
    }
  }

  return (
    <section className="conversation-card">
      <div className="conversation-heading"><Link href="/chats" className="text-button">← Chats</Link><div>{recipient ? <><h3>{recipient.displayName}</h3><span>@{recipient.username} · {recipient.id}</span></> : <h3>Private conversation</h3>}</div><div className="conversation-actions"><button className="text-button" type="button" onClick={refreshMessages} disabled={busy || !online}>Refresh</button>{recipient && <button className="text-button" type="button" onClick={blockRecipient} disabled={blocking || !online}>{blocking ? "Blocking…" : "Block"}</button>}</div></div>
      <div className="message-list" aria-live="polite">
        {busy && messages.length === 0 && outbox.length === 0 ? <MessageListSkeleton /> : messages.length === 0 && outbox.length === 0 ? <p className="chat-empty">This is the beginning of your conversation.</p> : (
          <>
            {hasMore && messages.length >= 50 && online && (
              <button className="text-button" type="button" onClick={() => void loadOlderMessages()} disabled={loadingOlder}>
                {loadingOlder ? "Loading older…" : "Load older messages"}
              </button>
            )}
            {messages.map((message) => (
              <article className={`message-bubble ${message.senderId === ownUserId ? "message-own" : "message-their"}`} key={message.id}>
                {editingId === message.id ? (
                  <div className="message-edit">
                    <textarea
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      maxLength={4000}
                      rows={2}
                      disabled={mutatingId === message.id}
                    />
                    <div>
                      <button className="text-button" type="button" onClick={() => saveEdit(message.id)} disabled={mutatingId === message.id || !editBody.trim()}>
                        {mutatingId === message.id ? "Saving…" : "Save"}
                      </button>
                      <button className="text-button" type="button" onClick={() => { setEditingId(null); setEditBody(""); }} disabled={mutatingId === message.id}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {message.body && <p>{message.body}</p>}
                    {message.mediaId && (
                      <a
                        className="message-media"
                        href={`/api/media/${encodeURIComponent(message.mediaId)}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {message.mediaMime?.startsWith("image/") ? "View image" : "Open attachment"} · {message.mediaName || "File"}
                      </a>
                    )}
                  </>
                )}
                <small>
                  {new Date(message.createdAt).toLocaleString()} · Sent
                  {message.senderId === ownUserId && online && editingId !== message.id && (
                    <>
                      {" · "}
                      <button className="text-button" type="button" onClick={() => { setEditingId(message.id); setEditBody(message.body); }} disabled={mutatingId === message.id}>Edit</button>
                      {" · "}
                      <button className="text-button" type="button" onClick={() => deleteMessage(message.id)} disabled={mutatingId === message.id}>
                        {mutatingId === message.id ? "Deleting…" : "Delete"}
                      </button>
                    </>
                  )}
                </small>
              </article>
            ))}
            {outbox.map((item) => (
              <article className="message-bubble message-own" key={item.operationId}>
                <p>{item.body}</p>
                <small>
                  {new Date(item.createdAt).toLocaleString()} · {item.status === "failed" ? `Failed (${item.error || "Error"})` : "Pending offline sync"}
                  {item.status === "failed" && online && (
                    <> · <button className="text-button" type="button" onClick={() => retryOutboxItem(item.operationId)}>Retry</button></>
                  )}
                </small>
              </article>
            ))}
          </>
        )}
      </div>
      {!online && <p className="chat-error" role="status">Offline: showing cached messages. New messages will queue locally and sync when you reconnect.</p>}
      {error && <p className="chat-error" role="alert">{error}</p>}
      <form className="message-compose" onSubmit={send}>
        <label className="sr-only" htmlFor="message-body">Message</label>
        <textarea id="message-body" value={body} onChange={(event) => { const next = event.target.value; setBody(next); void saveDraft(`chat:${ownUserId}:${recipientId}`, next); }} maxLength={4000} rows={2} placeholder="Write a message…" disabled={sending || busy || !recipient} />
        <label className="text-button media-picker" htmlFor="message-media">Attach</label>
        <input
          id="message-media"
          className="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,audio/ogg,audio/mpeg,audio/wav,audio/webm,application/pdf"
          onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
          disabled={sending || busy || !recipient || !online}
        />
        {selectedFile && <small className="selected-media">{selectedFile.name}<button type="button" className="text-button" onClick={() => setSelectedFile(null)}>Remove</button></small>}
        <button className="primary-button" disabled={sending || (!body.trim() && !selectedFile) || !recipient}>{sending ? "Sending…" : online ? "Send" : "Queue offline"}</button>
        <small>Media up to 10 MB · Messages expire from the server after 30 days</small>
      </form>
    </section>
  );
}
