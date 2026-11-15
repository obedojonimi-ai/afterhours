"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type Person = { userId: string; username: string };
type Conversation = { $id: string; kind: "private" | "group"; title?: string; unreadCount: number };
type Message = { $id: string; body: string; createdAt: string; isMine: boolean };
type Invite = { $id: string; conversationId: string; from: string; to: string };
type Profile = { userId: string; username: string };
type Data = { user: { id: string; email: string; name: string }; profile: Profile | null; friends: { $id: string; from: string; to: string }[]; requests: { $id: string; from: string }[]; invitations: Invite[]; conversations: Conversation[] };

const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT?.replace(/\/$/, "");
const project = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const navItems = ["Chats", "Friends", "Groups", "Invitations", "Profile"] as const;
type Section = (typeof navItems)[number];
const icons: Record<Section, string> = { Chats: "◌", Friends: "♙", Groups: "◫", Invitations: "↗", Profile: "◉" };

async function appwrite(path: string, method = "GET", body?: unknown) {
  if (!endpoint || !project) throw new Error("Add your Appwrite endpoint and project ID to .env.local, then restart the app.");
  const response = await fetch(`${endpoint}${path}`, { method, credentials: "include", headers: { "X-Appwrite-Project": project, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "Appwrite authentication failed.");
  return result;
}

export default function ChatApp() {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<Section>("Chats");
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [term, setTerm] = useState("");
  const [searchResults, setSearchResults] = useState<Person[]>([]);
  const [authMode, setAuthMode] = useState<"login" | "signup" | "recover" | "reset">("login");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [draft, setDraft] = useState("");
  const [groupName, setGroupName] = useState("");
  const [recovery, setRecovery] = useState<{ userId: string; secret: string } | null>(null);

  const api = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    const response = await fetch("/api/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Something went wrong.");
    return result;
  }, []);

  const refresh = useCallback(async () => {
    const jwt = await appwrite("/account/jwts", "POST", {});
    const linked = await fetch("/api/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jwt: jwt.jwt }) });
    if (!linked.ok) throw new Error("Could not establish a secure app session.");
    const next = await api("bootstrap") as Data;
    setData(next);
    setUsername(next.profile?.username || "");
    if (!next.profile) setSection("Profile");
  }, [api]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const userId = params.get("userId");
    const secret = params.get("secret");
    if (userId && secret) {
      const frame = window.requestAnimationFrame(() => { setRecovery({ userId, secret }); setAuthMode("reset"); });
      return () => window.cancelAnimationFrame(frame);
    }
    let active = true;
    // Initial session check; state updates happen after the network request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh().catch(() => { if (active) setData(null); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    if (!data) return;
    const timer = window.setTimeout(() => {
      if (!term.trim()) { setSearchResults([]); return; }
      api("search", { term }).then((r) => setSearchResults(r.results)).catch((e) => setError(e.message));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [term, data, api]);

  const loadMessages = useCallback(async (conversation: Conversation) => {
    setSelected(conversation);
    try {
      const result = await api("messages", { conversationId: conversation.$id });
      setMessages(result.messages);
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't load messages."); }
  }, [api]);

  useEffect(() => {
    if (!selected) return;
    const timer = window.setInterval(() => api("messages", { conversationId: selected.$id }).then((r) => setMessages(r.messages)).catch(() => {}), 4000);
    return () => window.clearInterval(timer);
  }, [selected, api]);

  useEffect(() => {
    if (!data) return;
    const renew = () => { void appwrite("/account/jwts", "POST", {}).then((r) => fetch("/api/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jwt: r.jwt }) })); };
    const timer = window.setInterval(renew, 10 * 60 * 1000);
    window.addEventListener("focus", renew);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", renew); };
  }, [data]);

  const act = async (fn: () => Promise<unknown>, success?: string) => {
    setBusy(true); setError(""); setNotice("");
    try { await fn(); if (success) setNotice(success); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
  };

  async function authenticate(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (authMode === "signup") {
        await appwrite("/account", "POST", { userId: crypto.randomUUID().replaceAll("-", ""), email, password, name: name.trim() || "Anonymous" });
      } else if (authMode === "reset" && recovery) {
        await appwrite("/account/recovery", "PUT", { userId: recovery.userId, secret: recovery.secret, password });
        setNotice("Password updated. Sign in with your new password."); setAuthMode("login"); setPassword(""); setRecovery(null); setBusy(false); return;
      } else if (authMode === "recover") {
        await appwrite("/account/recovery", "POST", { email, url: `${window.location.origin}/` });
        setNotice("If the address is registered, a recovery link is on its way."); setBusy(false); return;
      }
      await appwrite("/account/sessions/email", "POST", { email, password });
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Sign-in failed."); }
    finally { setBusy(false); }
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault(); if (!selected || !draft.trim()) return;
    const body = draft.trim(); setDraft("");
    try { await api("send-message", { conversationId: selected.$id, body }); const r = await api("messages", { conversationId: selected.$id }); setMessages(r.messages); }
    catch (e) { setError(e instanceof Error ? e.message : "Message failed."); setDraft(body); }
  }

  const friends = useMemo(() => (data?.friends || []).map((edge) => edge.from === data?.user.id ? edge.to : edge.from), [data]);
  const conversations = data?.conversations || [];
  const friendConvos = conversations.filter((c) => c.kind === "private");
  const groupConvos = conversations.filter((c) => c.kind === "group");
  const startOAuth = () => {
    if (!endpoint || !project) { setError("Set Appwrite environment variables to continue."); return; }
    const success = encodeURIComponent(window.location.origin);
    const failure = encodeURIComponent(`${window.location.origin}?auth=failed`);
    window.open(`${endpoint}/account/oauth2/google?project=${encodeURIComponent(project)}&success=${success}&failure=${failure}`, "_self");
  };

  if (loading) return <div className="splash"><div className="brand-mark">a</div><div className="loader"/><span>Opening your quiet space</span></div>;
  if (!data) return <main className="auth-shell">
    <div className="auth-card">
      <div className="brand-lockup"><div className="brand-mark">a</div><span>afterhours</span></div>
      <div className="auth-copy"><div className="eyebrow"><i/> A quieter kind of connection</div><h1>{authMode === "signup" ? "Find your people." : authMode === "recover" || authMode === "reset" ? "Back to your space." : "Say what you\nneed to say."}</h1><p>Real conversations. No names attached.</p></div>
      {error && <div className="alert">{error}</div>}{notice && <div className="success-note">{notice}</div>}
      <form className="auth-form" onSubmit={authenticate}>
        {authMode === "signup" && <label>Your name <input value={name} onChange={(e) => setName(e.target.value)} placeholder="What should we call you?" autoComplete="name" /></label>}
        {authMode !== "reset" && <label>Email address <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></label>}
        {authMode !== "recover" && <label>Password <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={authMode === "reset" ? "Choose a new password" : "At least 8 characters"} autoComplete={authMode === "signup" || authMode === "reset" ? "new-password" : "current-password"} /></label>}
        <button className="primary-btn full" disabled={busy}>{busy ? "Please wait…" : authMode === "signup" ? "Create your account" : authMode === "recover" ? "Send recovery link" : authMode === "reset" ? "Update password" : "Sign in"}<span>↗</span></button>
      </form>
      {authMode !== "reset" && authMode !== "recover" && <><div className="divider"><span>or continue with</span></div><button className="google-btn" onClick={startOAuth}><b>G</b> Continue with Google</button></>}
      <div className="auth-footer">{authMode === "login" ? <>New here? <button onClick={() => { setAuthMode("signup"); setError(""); }}>Create an account</button><button className="forgot" onClick={() => { setAuthMode("recover"); setError(""); }}>Forgot password?</button></> : <button onClick={() => { setAuthMode("login"); setError(""); }}>← Back to sign in</button>}</div>
      <p className="privacy-line">Your identity stays yours. Messages never show who sent them.</p>
    </div>
  </main>;

  return <main className="app-shell">
    <aside className="sidebar">
      <div className="brand-lockup"><div className="brand-mark">a</div><span>afterhours</span></div>
      <div className="workspace-label">YOUR SPACE <span className="live-dot"/></div>
      <nav>{navItems.map((item) => <button key={item} className={`nav-item ${section === item ? "active" : ""}`} onClick={() => { setSection(item); if (item !== "Chats") setSelected(null); }}><span className="nav-icon">{icons[item]}</span>{item}{item === "Invitations" && ((data.requests.length + data.invitations.length) > 0) && <small>{data.requests.length + data.invitations.length}</small>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="trust-card"><span className="trust-icon">✳</span><div><b>Your words stay yours.</b><p>Chats are anonymous by design.</p></div></div><button className="user-menu" onClick={() => setSection("Profile")}><div className="avatar self">{data.profile?.username?.slice(0, 1).toUpperCase() || "?"}</div><div className="user-label"><b>{data.profile ? `@${data.profile.username}` : "Finish profile"}</b><span>Private account</span></div><span className="more">···</span></button></div>
    </aside>
    <section className="main-area">
      <header className="topbar"><div className="mobile-brand"><div className="brand-mark">a</div><span>afterhours</span></div><div className="top-context"><span className="status-pip"/> Your quiet corner of the internet</div><button className="top-avatar" onClick={() => setSection("Profile")}>{data.profile?.username?.slice(0,1).toUpperCase() || "?"}</button></header>
      <div className="content-grid">
        <section className={`list-pane ${selected ? "mobile-hidden" : ""}`}>
          <div className="page-heading"><div><div className="eyebrow">GOOD TO SEE YOU <i/></div><h1>{section === "Chats" ? "Your conversations" : section === "Friends" ? "Your people" : section === "Groups" ? "Group spaces" : section === "Invitations" ? "Invitations" : "Your profile"}</h1><p>{section === "Chats" ? "Pick up where the words left off." : section === "Friends" ? "A small circle, honest conversations." : section === "Groups" ? "Find your people and talk freely." : section === "Invitations" ? "You’re always in control." : "Your identity, on your terms."}</p></div><span className="date-chip">ANONYMOUS BY DEFAULT</span></div>
          {error && <div className="alert inline-alert">{error}<button onClick={() => setError("")}>×</button></div>}{notice && <div className="success-note inline-alert">{notice}<button onClick={() => setNotice("")}>×</button></div>}
          {section === "Profile" ? <div className="profile-card"><div className="profile-avatar">{data.profile?.username?.slice(0, 1).toUpperCase() || "?"}</div><h2>{data.profile ? `@${data.profile.username}` : "Choose your username"}</h2><p>{data.user.email}</p><div className="uid-row"><span>PLATFORM UID</span><code>{data.user.id}</code></div><form className="inline-form" onSubmit={(e) => { e.preventDefault(); act(() => api("create-profile", { username }), data.profile ? "Username updated." : "Your username is ready."); }}><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. nightowl_7" minLength={3} maxLength={20} /><button className="primary-btn" disabled={busy}>{data.profile ? "Update username" : "Save username"}</button></form><button className="subtle-btn" onClick={() => { if (confirm("Connect Google to this signed-in account? Appwrite will verify the Google identity before linking it.")) startOAuth(); }}>Connect Google sign-in</button><button className="subtle-btn" onClick={async () => { try { await appwrite("/account/sessions/current", "DELETE"); } catch {} await fetch("/api/session", { method: "DELETE" }); setData(null); setSection("Chats"); }}>Sign out</button></div> : <>
            <div className="search-wrap"><span>⌕</span><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Find someone by username or UID"/><kbd>⌘ K</kbd></div>
            {term && <div className="search-results">{searchResults.length ? searchResults.map((person) => <div className="search-result" key={person.userId}><div className="avatar">✳</div><div className="search-person"><b>@{person.username}</b><small>{person.userId}</small></div><button className="mini-btn" disabled={busy} onClick={() => act(() => api("friend-request", { userId: person.userId }), "Friend request sent.")}>Add friend</button></div>) : <div className="search-empty">No matching people yet.</div>}</div>}
            {section === "Chats" && <><div className="section-title">PRIVATE CHATS <span>{friendConvos.length}</span></div><div className="conversation-list">{friendConvos.map((c) => <ConversationRow key={c.$id} conversation={c} onClick={() => loadMessages(c)} active={selected?.$id === c.$id}/>)}</div>{!friendConvos.length && <Empty icon="◌" title="A little quiet in here" copy="Add a friend and start a conversation when you’re ready."/>}</>}
          {section === "Friends" && <><div className="section-title">FRIENDS <span>{friends.length}</span></div>{friends.length ? friends.map((id) => <FriendRow key={id} id={id} onBlock={() => { if (confirm("Block this person? Your private chat access will be revoked.")) act(() => api("block", { userId: id }), "This person is blocked."); }} onStart={() => act(async () => { const r = await api("open-private", { userId: id }); await refresh(); await loadMessages(r.conversation); }, "Conversation opened.")}/>) : <Empty icon="♙" title="Your circle starts here" copy="Search for someone by username or UID to send a friend request."/>}{data.requests.length > 0 && <><div className="section-title spaced">PENDING REQUESTS <span>{data.requests.length}</span></div>{data.requests.map((r) => <div className="request-row" key={r.$id}><div className="avatar">✳</div><div className="search-person"><b>Someone found you</b><small>Anonymous profile · {r.from.slice(0, 8)}…</small></div><button className="mini-btn" onClick={() => act(() => api("respond-friend", { id: r.$id, accept: true }), "Friend request accepted.")}>Accept</button><button className="icon-btn" aria-label="Decline request" onClick={() => act(() => api("respond-friend", { id: r.$id, accept: false }))}>×</button></div>)}</>}</>}
            {section === "Groups" && <><form className="create-group" onSubmit={(e) => { e.preventDefault(); act(async () => { await api("create-group", { title: groupName }); setGroupName(""); }, "Your group is ready."); }}><input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Name a new group" maxLength={48}/><button className="primary-btn" disabled={busy || !groupName.trim()}>＋ Create group</button></form><div className="section-title">YOUR GROUPS <span>{groupConvos.length}</span></div>{groupConvos.length ? groupConvos.map((c) => <ConversationRow key={c.$id} conversation={c} onClick={() => loadMessages(c)} active={selected?.$id === c.$id}/>) : <Empty icon="◫" title="Nothing but room to talk" copy="Create a group for the conversations you want to have."/>}</>}
            {section === "Invitations" && <>{data.invitations.length + data.requests.length === 0 ? <Empty icon="↗" title="No invitations right now" copy="New requests and group invites will show up here."/> : <>{data.requests.map((r) => <div className="request-row" key={r.$id}><div className="avatar">✳</div><div className="search-person"><b>Friend request</b><small>From UID {r.from.slice(0, 8)}…</small></div><button className="mini-btn" onClick={() => act(() => api("respond-friend", { id: r.$id, accept: true }))}>Accept</button><button className="icon-btn" onClick={() => act(() => api("respond-friend", { id: r.$id, accept: false }))}>×</button></div>)}{data.invitations.map((inv) => <div className="request-row" key={inv.$id}><div className="avatar group">◫</div><div className="search-person"><b>Group invitation</b><small>UID {inv.from.slice(0, 8)}… invited you</small></div><button className="mini-btn" onClick={() => act(() => api("respond-invite", { id: inv.$id, accept: true }), "You joined the group.")}>Accept</button><button className="icon-btn" onClick={() => act(() => api("respond-invite", { id: inv.$id, accept: false }))}>×</button></div>)}</>}</>}
          </>}
          {!data.profile && <div className="profile-nudge"><span>✳</span><p>Claim a username before you start connecting.</p><button onClick={() => setSection("Profile")}>Set up profile ↗</button></div>}
        </section>
        <section className={`chat-pane ${selected ? "show-chat" : ""}`}>
          {selected ? <><div className="chat-header"><button className="back-mobile" onClick={() => setSelected(null)}>←</button><div className="chat-ident"><div className={`avatar ${selected.kind === "group" ? "group" : ""}`}>{selected.kind === "group" ? "◫" : "✳"}</div><div><b>{selected.kind === "group" ? selected.title : "Anonymous friend"}</b><span>{selected.kind === "group" ? "Group conversation" : "Messages are private"}</span></div></div><div className="chat-tools">{selected.kind === "group" && <><button className="icon-btn" title="Invite someone" onClick={() => { const id = prompt("Enter the person’s username or UID"); if (id) api("search", { term: id }).then((r) => { const p = r.results?.[0]; if (!p) throw new Error("No user found. Search by their exact username or UID."); return act(() => api("invite-group", { conversationId: selected.$id, userId: p.userId }), "Invitation sent. They must accept to join."); }).catch((e) => setError(e.message)); }}>＋</button><button className="icon-btn" title="Leave group" onClick={() => { if (confirm("Leave this group? You’ll lose access to its conversations.")) act(() => api("leave-group", { conversationId: selected.$id }), "You left the group."); setSelected(null); }}>↗</button></>}<button className="icon-btn" title="Report conversation" onClick={() => { const reason = prompt("Tell us what happened"); if (reason) act(() => api("report", { conversationId: selected.$id, reason })); }}>⚑</button></div></div><div className="messages-area">{messages.length ? messages.map((m) => <div className={`message-row ${m.isMine ? "mine" : ""}`} key={m.$id}><div className="message-avatar">✳</div><div className="message-body"><div className="message-label">ANONYMOUS</div><div className="bubble">{m.body}</div><time>{new Date(m.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time></div></div>) : <div className="chat-empty"><span>✳</span><h3>A blank page, together.</h3><p>Say hello when you’re ready.</p></div>}</div><form className="composer" onSubmit={sendMessage}><input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write something honest…" maxLength={2000}/><span className="char-count">{draft.length}/2000</span><button className="send-btn" disabled={!draft.trim()}>↑</button></form><div className="composer-foot">Messages are anonymous to other members <span>⟡</span></div></> : <div className="chat-welcome"><div className="welcome-orbit"><span>✳</span><i/><i/><i/></div><div className="eyebrow">TAKE YOUR TIME</div><h2>Some things are easier<br/>when no one knows your name.</h2><p>Choose a conversation, or find someone new to talk to.</p><button className="text-link" onClick={() => setSection("Friends")}>Explore your circle <span>↗</span></button><div className="welcome-note">Your identity is never shown in chat. <span>✦</span></div></div>}
        </section>
      </div>
      <nav className="mobile-nav">{navItems.map((item) => <button key={item} onClick={() => { setSection(item); setSelected(null); }} className={section === item ? "active" : ""}><span>{icons[item]}</span>{item}</button>)}</nav>
    </section>
  </main>;
}

function ConversationRow({ conversation, onClick, active }: { conversation: Conversation; onClick: () => void; active: boolean }) {
  return <button className={`conversation-row ${active ? "selected" : ""}`} onClick={onClick}><div className={`avatar ${conversation.kind === "group" ? "group" : ""}`}>{conversation.kind === "group" ? "◫" : "✳"}</div><div className="conversation-info"><b>{conversation.kind === "group" ? conversation.title : "Anonymous friend"}</b><span>{conversation.kind === "group" ? "Group space" : "A private conversation"}</span></div>{conversation.unreadCount > 0 ? <span className="unread-badge">{conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}</span> : <span className="row-time">{conversation.kind === "group" ? "GROUP" : "PRIVATE"}</span>}</button>;
}
function FriendRow({ id, onStart, onBlock }: { id: string; onStart: () => void; onBlock: () => void }) {
  const [person, setPerson] = useState<Person | null>(null);
  useEffect(() => { fetch("/api/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "search", term: id }) }).then((r) => r.json()).then((r) => setPerson(r.results?.[0] || { userId: id, username: id.slice(0, 10) })); }, [id]);
  return <div className="friend-row"><div className="avatar">✳</div><div className="search-person"><b>@{person?.username || "…"}</b><small>Platform UID · {id.slice(0, 10)}…</small></div><button className="mini-btn" onClick={onStart}>Message <span>↗</span></button><button className="icon-btn" title="Block person" onClick={onBlock}>⊘</button></div>;
}
function Empty({ icon, title, copy }: { icon: string; title: string; copy: string }) { return <div className="empty-state"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{copy}</p></div>; }
