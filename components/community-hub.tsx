"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { getCachedCommunities, saveCachedCommunities } from "@/lib/offline/db";
import { ChatListSkeleton, MessageListSkeleton } from "@/components/skeletons";

type Kind = "group" | "channel";
type Community = { id: string; name: string; description: string; createdAt: string };
type Message = { id: string; senderId: string; body: string; createdAt: string };
type CommunityMember = { id: string; username: string; displayName: string; role: "owner" | "admin" | "member" };

export function CommunityHub({ kind, initialCommunities }: Readonly<{ kind: Kind; initialCommunities: Community[] }>) {
  const [communities, setCommunities] = useState<Community[]>(initialCommunities);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialCommunities.length > 0) {
      void saveCachedCommunities(kind, initialCommunities);
    }
  }, [initialCommunities, kind]);

  const load = useCallback(async (initial = false) => {
    if (!initial) { setLoading(true); setError(""); }
    if (!navigator.onLine) {
      const cached = await getCachedCommunities(kind);
      setCommunities(cached);
      setLoading(false);
      return;
    }
    try {
      const response = await fetch(`/api/communities?kind=${kind}`, { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Communities are unavailable.");
      void saveCachedCommunities(kind, data.communities);
      setCommunities(data.communities);
    } catch (cause) {
      const cached = await getCachedCommunities(kind);
      if (cached.length > 0) { setCommunities(cached); return; }
      setError(cause instanceof Error ? cause.message : "Communities are unavailable.");
    } finally { setLoading(false); }
  }, [kind]);


  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/communities", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, name, description }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create this community.");
      setName(""); setDescription(""); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create this community."); }
    finally { setBusy(false); }
  }

  return <div className="community-hub">
    <form className="community-form" onSubmit={create}>
      <h3>Create a {kind}</h3>
      <label htmlFor={`${kind}-name`}>Name</label>
      <input id={`${kind}-name`} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required placeholder={`Name this ${kind}`} />
      <label htmlFor={`${kind}-description`}>Description <span>(optional)</span></label>
      <textarea id={`${kind}-description`} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} rows={3} placeholder="What is this space for?" />
      <button className="primary-button community-submit" type="submit" disabled={busy || !name.trim()}>{busy ? "Creating…" : `Create ${kind}`}</button>
    </form>
    <div className="community-list-heading"><h3>Your {kind === "group" ? "groups" : "channels"}</h3><button type="button" className="text-button" onClick={() => void load()} disabled={loading}>{loading ? "Loading…" : "Refresh"}</button></div>
    {error && <p className="chat-error" role="alert">{error}</p>}
    {loading && communities.length === 0 ? <ChatListSkeleton /> : communities.length === 0 ? <p className="chat-empty">You haven’t created or joined any {kind === "group" ? "groups" : "channels"} yet.</p> : <div className="chat-list">{communities.map((community) => <Link className="community-item" key={community.id} href={`/${kind === "group" ? "groups" : "channels"}/${community.id}`}><span className="chat-avatar" aria-hidden="true">{community.name.slice(0, 1).toUpperCase()}</span><span className="chat-list-copy"><strong>{community.name}</strong><small>{community.description || `Created ${new Date(community.createdAt).toLocaleDateString()}`}</small></span></Link>)}</div>}
  </div>;
}

export function CommunityRoom({ kind, communityId, ownUserId, initialMessages, initialMembers = [] }: Readonly<{ kind: Kind; communityId: string; ownUserId: string; initialMessages: Message[]; initialMembers?: CommunityMember[] }>) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [members, setMembers] = useState<CommunityMember[]>(initialMembers);
  const [body, setBody] = useState("");
  const [memberId, setMemberId] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const api = `/api/communities/${kind}/${communityId}`;

  useEffect(() => {
    let active = true;
    const poll = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      try {
        const response = await fetch(api, { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (active && Array.isArray(data.messages)) setMessages(data.messages);
        if (active && Array.isArray(data.members)) setMembers(data.members);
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
  }, [api]);

  const load = useCallback(async (initial = false) => {
    if (!initial) { setLoading(true); setError(""); }
    try {
      const response = await fetch(api, { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Messages are unavailable.");
      setMessages(data.messages);
      if (Array.isArray(data.members)) setMembers(data.members);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Messages are unavailable."); }
    finally { setLoading(false); }
  }, [api]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!body.trim() || busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(api, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body, operationId: crypto.randomUUID() }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not post this message.");
      setMessages((items) => [...items, data.message]); setBody("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not post this message."); }
    finally { setBusy(false); }
  }

  async function removeMessage(messageId: string) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(api, { method: "DELETE", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messageId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete this message.");
      setMessages((items) => items.filter((item) => item.id !== messageId));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete this message."); }
    finally { setBusy(false); }
  }

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch(api, { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memberId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not add this member.");
      setMemberId("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not add this member."); }
    finally { setBusy(false); }
  }

  async function removeMember() {
    if (memberId.length !== 10 || busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(api, { method: "DELETE", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memberId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not remove this member.");
      setMemberId("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not remove this member."); }
    finally { setBusy(false); }
  }

  const ownMember = members.find((member) => member.id === ownUserId);
  const canManageMembers = ownMember?.role === "owner";
  const canPublish = kind === "group" || ownMember?.role === "owner" || ownMember?.role === "admin";

  return <section className="conversation-card">
    <div className="conversation-heading"><Link className="text-button" href={`/${kind === "group" ? "groups" : "channels"}`}>← Back</Link><div><h3>{kind === "group" ? "Group conversation" : "Channel posts"}</h3><span>{kind === "group" ? "Only members can read and send messages." : "Only channel owners and administrators can publish."}</span></div><button type="button" className="text-button" onClick={() => void load()} disabled={loading}>Refresh</button></div>
    <div className="message-list" aria-live="polite">{loading && messages.length === 0 ? <MessageListSkeleton /> : messages.length === 0 ? <p className="chat-empty">This space is ready for its first message.</p> : messages.map((message) => <article className={`message-bubble ${message.senderId === ownUserId ? "message-own" : "message-their"}`} key={message.id}><p>{message.body}</p><small>{new Date(message.createdAt).toLocaleString()}{message.senderId === ownUserId && <> · <button type="button" className="text-button" disabled={busy} onClick={() => void removeMessage(message.id)}>Delete</button></>}</small></article>)}</div>
    {error && <p className="chat-error" role="alert">{error}</p>}
    <section className="community-members" aria-label={`${kind === "group" ? "Group" : "Channel"} members`}>
      <div className="community-members-heading"><h3>Members</h3><span>{members.length}</span></div>
      {members.length === 0 ? <p className="chat-empty">No members are available.</p> : <div className="community-member-list">{members.map((member) => <div className="community-member" key={member.id}><span className="chat-avatar" aria-hidden="true">{member.displayName.slice(0, 1).toUpperCase()}</span><div><strong>{member.displayName}</strong><small>@{member.username}</small></div><span className="member-role">{member.role}</span></div>)}</div>}
    </section>
    {canManageMembers && <form className="member-add-form" onSubmit={addMember}><label htmlFor="member-id">Manage member by account ID</label><div><input id="member-id" inputMode="numeric" maxLength={10} pattern="[0-9]{10}" required value={memberId} onChange={(event) => setMemberId(event.target.value.replace(/\D/g, ""))} placeholder="10-digit ID" /><button className="text-button" disabled={busy || memberId.length !== 10}>Add</button><button className="text-button" type="button" onClick={() => void removeMember()} disabled={busy || memberId.length !== 10}>Remove</button></div><small>Only the owner can add or remove members.</small></form>}
    {canPublish ? <form className="message-compose" onSubmit={submit}><label className="sr-only" htmlFor="community-message">Message</label><textarea id="community-message" value={body} onChange={(event) => setBody(event.target.value)} maxLength={4000} rows={2} placeholder={kind === "group" ? "Write a message…" : "Write a channel post…"} disabled={busy} /><button className="primary-button" disabled={busy || !body.trim()}>{busy ? "Sending…" : kind === "group" ? "Send" : "Publish"}</button><small>Text only · Messages and posts expire from the server after 30 days</small></form> : null}
  </section>;
}
