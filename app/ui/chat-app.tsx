"use client";

import { CSSProperties, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "./icons";
import { PwaInstall } from "./pwa";

type Person = { userId: string; username: string };
type Conversation = { $id: string; kind: "private" | "group"; title?: string; ownerId?: string; preview?: string; lastMessageMine?: boolean; lastMessageAt?: string; unreadCount: number; recentMessages?: Message[] };
type Message = { $id: string; body: string; createdAt: string; isMine: boolean; senderUsername?: string; pending?: boolean };
type Invite = { $id: string; conversationId: string; from: string; to: string };
type Profile = { userId: string; username: string; themeMode?: "light" | "dark"; accentColor?: string; avatarImage?: string; chatBackground?: string };
type Data = { user: { id: string; email: string; name: string }; profile: Profile | null; friends: { $id: string; from: string; to: string }[]; friendUsernames?: Record<string, string>; requests: { $id: string; from: string }[]; invitations: Invite[]; conversations: Conversation[] };
type DialogState =
  | { kind: "confirm"; title: string; message: string; confirmLabel: string; destructive?: boolean }
  | { kind: "text"; title: string; message: string; inputLabel: string; placeholder: string; confirmLabel: string; maxLength: number };
type DialogResult = boolean | string | null;

const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT?.replace(/\/$/, "");
const project = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const accentColors = ["#ec4899", "#8b5cf6", "#06b6d4", "#22c55e", "#f97316", "#ef4444"];
const mediaUrl = (fileId?: string) => fileId ? `/api/media?file=${encodeURIComponent(fileId)}` : undefined;
const cachePrefix = "afterhours:";
const messageCacheLimit = 30;
const bootstrapCacheKey = `${cachePrefix}bootstrap:v1`;
const bootstrapCacheTimeKey = `${cachePrefix}bootstrap-time:v1`;
const bootstrapCacheTtl = 5 * 60_000;
const messageCacheKey = (userId: string, conversationId: string) => `${cachePrefix}messages:v1:${userId}:${conversationId}`;
const navItems = ["Chats", "Friends", "Groups", "Invitations", "Profile"] as const;
type Section = (typeof navItems)[number];
const mobileNavItems = navItems;
const icons: Record<Section, IconName> = { Chats: "chat", Friends: "friends", Groups: "groups", Invitations: "invitations", Profile: "profile" };

function readLocalCache<T>(key: string): T | null {
  try {
    const value = window.localStorage.getItem(key);
    return value ? JSON.parse(value) as T : null;
  } catch {
    return null;
  }
}

function writeLocalCache(key: string, value: unknown) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage may be disabled or full. */ }
}

function clearLocalCache() {
  try {
    for (let index = window.localStorage.length - 1; index >= 0; index--) {
      const key = window.localStorage.key(index);
      if (key?.startsWith(cachePrefix)) window.localStorage.removeItem(key);
    }
  } catch { /* Storage may be disabled. */ }
}

function clearOtherMessageCaches(userId: string) {
  const activePrefix = `${cachePrefix}messages:v1:${userId}:`;
  try {
    for (let index = window.localStorage.length - 1; index >= 0; index--) {
      const key = window.localStorage.key(index);
      if (key?.startsWith(`${cachePrefix}messages:v1:`) && !key.startsWith(activePrefix)) window.localStorage.removeItem(key);
    }
  } catch { /* Storage may be disabled. */ }
}

async function appwrite(path: string, method = "GET", body?: unknown) {
  if (!endpoint || !project) throw new Error("Add your Appwrite endpoint and project ID to .env.local, then restart the app.");
  let response: Response;
  try {
    response = await fetch(`${endpoint}${path}`, { method, credentials: "include", headers: { "X-Appwrite-Project": project, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  } catch (error) {
    if (error instanceof TypeError) throw new Error("Could not reach Appwrite. Check your connection and make sure this website's origin is registered under Appwrite Auth → Settings → Platforms → Web.");
    throw error;
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "Appwrite authentication failed.");
  return result;
}

async function prepareImage(file: File, maxDimension: number) {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Choose an image smaller than 8 MB.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Your browser couldn't process that image.");
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const sampler = document.createElement("canvas");
  sampler.width = 1;
  sampler.height = 1;
  const sampleContext = sampler.getContext("2d");
  if (!sampleContext) throw new Error("Your browser couldn't process that image.");
  sampleContext.fillStyle = "#fff";
  sampleContext.fillRect(0, 0, 1, 1);
  sampleContext.drawImage(canvas, 0, 0, 1, 1);
  const pixel = sampleContext.getImageData(0, 0, 1, 1).data;
  const accentColor = `#${[0, 1, 2].map((index) => Math.round(pixel[index] * 0.72 + 255 * 0.28).toString(16).padStart(2, "0")).join("")}`;
  for (const quality of [0.72, 0.58, 0.44]) {
    const dataUrl = canvas.toDataURL("image/webp", quality);
    if (dataUrl.length <= 190_000) return { dataUrl, accentColor };
  }
  throw new Error("That image is too detailed to save. Try a smaller image.");
}

export default function ChatApp() {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<Section>("Chats");
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [animatedMessageIds, setAnimatedMessageIds] = useState<Set<string>>(() => new Set());
  const [deletingMessageId, setDeletingMessageId] = useState("");
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [term, setTerm] = useState("");
  const [inboxQuery, setInboxQuery] = useState("");
  const [inboxFilter, setInboxFilter] = useState<"all" | "unread">("all");
  const [searchResults, setSearchResults] = useState<Person[]>([]);
  const [authMode, setAuthMode] = useState<"login" | "signup" | "recover" | "reset">("login");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [dialogValue, setDialogValue] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [draft, setDraft] = useState("");
  const [groupName, setGroupName] = useState("");
  const [recovery, setRecovery] = useState<{ userId: string; secret: string } | null>(null);
  const messagesAreaRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLInputElement>(null);
  const stickToBottomRef = useRef(true);
  const knownMessageIdsRef = useRef(new Set<string>());
  const recentlySentMessagesRef = useRef(new Map<string, { conversationId: string; message: Message; expiresAt: number }>());
  const locallyDeletedMessageIdsRef = useRef(new Set<string>());
  const accountGenerationRef = useRef(0);
  const activeAccountIdRef = useRef<string | null>(null);
  const selectedConversationIdRef = useRef<string | null>(null);
  const appearanceMutationRef = useRef(0);
  const dialogResolverRef = useRef<((result: DialogResult) => void) | null>(null);

  const scrollMessagesToLatest = useCallback((behavior: ScrollBehavior = "instant") => {
    const area = messagesAreaRef.current;
    if (area) area.scrollTo({ top: area.scrollHeight, behavior });
  }, []);

  function handleMessagesScroll() {
    const area = messagesAreaRef.current;
    if (!area) return;
    const atBottom = area.scrollHeight - area.scrollTop - area.clientHeight < 48;
    stickToBottomRef.current = atBottom;
    setShowJumpToLatest(!atBottom);
  }

  const applyMessages = useCallback((nextMessages: Message[], animateNew = true, mergeExisting = false) => {
    const serverIds = new Set(nextMessages.map((message) => message.$id));
    const mergedMessages = [...nextMessages];
    for (const [id, entry] of recentlySentMessagesRef.current) {
      if (serverIds.has(id) || entry.expiresAt <= Date.now()) {
        recentlySentMessagesRef.current.delete(id);
      } else if (entry.conversationId === selectedConversationIdRef.current) {
        mergedMessages.push(entry.message);
      }
    }
    const resolvedMessages = [...new Map(mergedMessages.map((message) => [message.$id, message])).values()]
      .filter((message) => !locallyDeletedMessageIdsRef.current.has(message.$id))
      .sort((first, second) => Date.parse(first.createdAt) - Date.parse(second.createdAt))
      .slice(-messageCacheLimit);
    const newIds = resolvedMessages.filter((message) => !knownMessageIdsRef.current.has(message.$id)).map((message) => message.$id);
    for (const id of newIds) knownMessageIdsRef.current.add(id);
    if (animateNew && newIds.length > 0) {
      setAnimatedMessageIds((current) => new Set([...current, ...newIds].slice(-100)));
    }
    setMessages((current) => {
      if (!mergeExisting) return resolvedMessages;
      return [...new Map([...current, ...resolvedMessages].map((message) => [message.$id, message])).values()]
        .filter((message) => !locallyDeletedMessageIdsRef.current.has(message.$id))
        .sort((first, second) => Date.parse(first.createdAt) - Date.parse(second.createdAt))
        .slice(-messageCacheLimit);
    });
    if (!stickToBottomRef.current) setShowJumpToLatest(true);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = data?.profile?.themeMode || "light";
    document.documentElement.style.setProperty("--accent", data?.profile?.accentColor || accentColors[0]);
  }, [data?.profile]);

  useEffect(() => {
    if (!error && !notice) return;
    const timer = window.setTimeout(() => {
      setError("");
      setNotice("");
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [error, notice]);

  const clearFeedback = useCallback(() => {
    setError("");
    setNotice("");
  }, []);
  const requestConfirmation = useCallback((options: Extract<DialogState, { kind: "confirm" }>) => new Promise<boolean>((resolve) => {
    dialogResolverRef.current = (result) => resolve(result === true);
    setDialog(options);
  }), []);
  const requestText = useCallback((options: Extract<DialogState, { kind: "text" }>) => new Promise<string | null>((resolve) => {
    dialogResolverRef.current = (result) => resolve(typeof result === "string" ? result : null);
    setDialogValue("");
    setDialog(options);
  }), []);
  const resolveDialog = useCallback((result: DialogResult) => {
    const resolve = dialogResolverRef.current;
    dialogResolverRef.current = null;
    setDialog(null);
    resolve?.(result);
  }, []);
  const api = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    const response = await fetch("/api/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
    const result = await response.json();
    if (!response.ok) {
      const error = new Error(result.error || "Something went wrong.") as Error & { status?: number };
      error.status = response.status;
      throw error;
    }
    return result;
  }, []);

  const refresh = useCallback(async () => {
    const generation = accountGenerationRef.current;
    // Signup may still have an Appwrite browser session. Username login instead
    // arrives with a server-verified HTTP-only session cookie already set.
    try {
      const jwt = await appwrite("/account/jwts", "POST", {});
      const linked = await fetch("/api/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jwt: jwt.jwt }) });
      if (!linked.ok) throw new Error("Could not establish a secure app session.");
    } catch {
      // Continue with the server-side session cookie; bootstrap will return a
      // clear sign-in error if neither session path is active.
    }
    const next = await api("bootstrap") as Data;
    if (generation !== accountGenerationRef.current) return;
    clearOtherMessageCaches(next.user.id);
    for (const conversation of next.conversations) {
      if (conversation.recentMessages) writeLocalCache(messageCacheKey(next.user.id, conversation.$id), conversation.recentMessages);
    }
    writeLocalCache(bootstrapCacheTimeKey, Date.now());
    activeAccountIdRef.current = next.user.id;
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
    const cached = readLocalCache<Data>(bootstrapCacheKey);
    const cachedAt = readLocalCache<number>(bootstrapCacheTimeKey) || 0;
    const cacheAge = Date.now() - cachedAt;
    const cacheIsFresh = !!cached?.user?.id && cacheAge >= 0 && cacheAge < bootstrapCacheTtl;
    if (cached?.user?.id) {
      activeAccountIdRef.current = cached.user.id;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setData(cached);
      setUsername(cached.profile?.username || "");
      if (!cached.profile) setSection("Profile");
      setLoading(false);
    }
    if (cacheIsFresh) return () => { active = false; };
    void refresh().catch((cause) => {
      if (!active) return;
      const failure = cause as Error & { status?: number };
      if (failure.status === 401 || /session|sign in/i.test(failure.message)) {
        setData(null);
        activeAccountIdRef.current = null;
        clearLocalCache();
      } else if (!cached) {
        setData(null);
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    if (data) writeLocalCache(bootstrapCacheKey, data);
  }, [data]);

  useEffect(() => {
    if (!data) return;
    const generation = accountGenerationRef.current;
    const timer = window.setTimeout(() => {
      if (!term.trim()) { setSearchResults([]); return; }
      api("search", { term }).then((r) => {
        if (generation === accountGenerationRef.current) setSearchResults(r.results);
      }).catch((e) => {
        if (generation === accountGenerationRef.current) setError(e instanceof Error ? e.message : "Search failed.");
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [term, data, api]);

  useEffect(() => {
    selectedConversationIdRef.current = selected?.$id || null;
  }, [selected]);

  const loadMessages = useCallback(async (conversation: Conversation) => {
    const generation = accountGenerationRef.current;
    selectedConversationIdRef.current = conversation.$id;
    stickToBottomRef.current = true;
    setShowJumpToLatest(false);
    knownMessageIdsRef.current.clear();
    setAnimatedMessageIds(new Set());
    setSelected(conversation);
    const userId = activeAccountIdRef.current;
    const cachedMessages = userId ? readLocalCache<Message[]>(messageCacheKey(userId, conversation.$id)) : null;
    const snapshot = cachedMessages ?? conversation.recentMessages ?? null;
    if (snapshot !== null) {
      applyMessages(snapshot, false);
      return;
    }
    setMessages([]);
    try {
      const result = await api("messages", { conversationId: conversation.$id });
      if (generation !== accountGenerationRef.current || selectedConversationIdRef.current !== conversation.$id) return;
      applyMessages(result.messages, false);
    } catch (e) {
      if (generation === accountGenerationRef.current) setError(e instanceof Error ? e.message : "Couldn't load messages.");
    }
  }, [api, applyMessages]);

  useEffect(() => {
    const userId = activeAccountIdRef.current;
    if (!selected || !userId) return;
    writeLocalCache(messageCacheKey(userId, selected.$id), messages.filter((message) => !message.pending && !message.$id.startsWith("local-")).slice(-messageCacheLimit));
  }, [messages, selected]);

  useEffect(() => {
    if (!selected) return;
    if (stickToBottomRef.current) scrollMessagesToLatest();
  }, [messages, selected, scrollMessagesToLatest]);

  useEffect(() => {
    if (!selected) return;
    const generation = accountGenerationRef.current;
    const conversationId = selected.$id;
    const userId = activeAccountIdRef.current;
    const cacheKey = userId ? messageCacheKey(userId, conversationId) : null;
    const poll = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const cached = cacheKey ? readLocalCache<Message[]>(cacheKey) : null;
      const since = cached?.at(-1)?.createdAt;
      void api("messages", { conversationId, ...(since ? { since } : {}) }).then((r) => {
        if (generation === accountGenerationRef.current && selectedConversationIdRef.current === conversationId) applyMessages(r.messages, true, true);
      }).catch(() => { });
    };
    const onVisibilityChange = () => { if (document.visibilityState === "visible") poll(); };
    const timer = window.setInterval(poll, 60_000);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [selected, api, applyMessages]);

  useEffect(() => {
    if (!data) return;
    const renew = () => {
      const cachedAt = readLocalCache<number>(bootstrapCacheTimeKey) || 0;
      if (Date.now() - cachedAt >= bootstrapCacheTtl) {
        void refresh().catch(() => { });
      } else {
        void fetch("/api/session", { method: "PATCH" });
      }
    };
    const timer = window.setInterval(renew, 10 * 60 * 1000);
    window.addEventListener("focus", renew);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", renew); };
  }, [data, refresh]);

  const act = async (fn: () => Promise<unknown>, success?: string) => {
    const generation = accountGenerationRef.current;
    setBusy(true); setError(""); setNotice("");
    try {
      await fn();
      if (generation !== accountGenerationRef.current) return;
      if (success) setNotice(success);
      await refresh();
    } catch (e) {
      if (generation === accountGenerationRef.current) setError(e instanceof Error ? e.message : "Something went wrong.");
    }
    finally { if (generation === accountGenerationRef.current) setBusy(false); }
  };

  async function signOut() {
    accountGenerationRef.current++;
    const generation = accountGenerationRef.current;
    setBusy(true);
    activeAccountIdRef.current = null;
    selectedConversationIdRef.current = null;
    clearFeedback();
    knownMessageIdsRef.current.clear();
    recentlySentMessagesRef.current.clear();
    locallyDeletedMessageIdsRef.current.clear();
    setAnimatedMessageIds(new Set());
    setSelected(null);
    setMessages([]);
    setData(null);
    setDraft("");
    setTerm("");
    setSearchResults([]);
    setInboxQuery("");
    setInboxFilter("all");
    setDeletingMessageId("");
    setEmail("");
    setPassword("");
    setName("");
    setUsername("");
    setAuthMode("login");
    setRecovery(null);
    setSection("Chats");
    try { await appwrite("/account/sessions/current", "DELETE"); } catch { /* The app cookie is cleared below. */ }
    try {
      const response = await fetch("/api/session", { method: "DELETE" });
      if (!response.ok && generation === accountGenerationRef.current) setError("Your app session could not be cleared. Please reload and try again.");
    } catch {
      if (generation === accountGenerationRef.current) setError("Your app session could not be cleared. Please reload and try again.");
    } finally {
      if (generation === accountGenerationRef.current) setBusy(false);
    }
  }

  async function deleteMessageForMe(message: Message) {
    if (!selected || deletingMessageId) return;
    const conversationId = selected.$id;
    const generation = accountGenerationRef.current;
    setDeletingMessageId(message.$id);
    clearFeedback();
    locallyDeletedMessageIdsRef.current.add(message.$id);
    window.setTimeout(() => locallyDeletedMessageIdsRef.current.delete(message.$id), 30_000);
    setMessages((current) => current.filter((item) => item.$id !== message.$id));
    const userId = activeAccountIdRef.current;
    if (userId) {
      const key = messageCacheKey(userId, conversationId);
      writeLocalCache(key, (readLocalCache<Message[]>(key) || []).filter((item) => item.$id !== message.$id));
    }
    try {
      await api("delete-message-for-me", { messageId: message.$id });
      if (generation !== accountGenerationRef.current) return;
      setNotice("Message removed from your chat.");
    } catch (e) {
      if (generation === accountGenerationRef.current) {
        locallyDeletedMessageIdsRef.current.delete(message.$id);
        if (selectedConversationIdRef.current === conversationId) {
          setMessages((current) => [...current, message]
            .sort((first, second) => Date.parse(first.createdAt) - Date.parse(second.createdAt)).slice(-messageCacheLimit));
        }
        setError(e instanceof Error ? e.message : "Couldn't remove that message.");
      }
    } finally {
      if (generation === accountGenerationRef.current) setDeletingMessageId("");
    }
  }

  async function saveImage(file: File | undefined, field: "avatarImage" | "chatBackground") {
    if (!file) return;
    const generation = accountGenerationRef.current;
    setBusy(true); setError(""); setNotice("");
    try {
      const image = await prepareImage(file, field === "avatarImage" ? 320 : 1200);
      const appearance = field === "avatarImage"
        ? { avatarImage: image.dataUrl }
        : { chatBackground: image.dataUrl, accentColor: image.accentColor };
      await api("update-preferences", appearance);
      if (generation !== accountGenerationRef.current) return;
      await refresh();
      if (generation !== accountGenerationRef.current) return;
      setNotice(field === "avatarImage" ? "Profile photo updated." : "Chat background updated — your accent now matches.");
    } catch (e) {
      if (generation === accountGenerationRef.current) setError(e instanceof Error ? e.message : "Couldn't save that image.");
    } finally {
      if (generation === accountGenerationRef.current) setBusy(false);
    }
  }

  function updateAppearance(appearance: Partial<Pick<Profile, "themeMode" | "accentColor" | "chatBackground" | "avatarImage">>) {
    const generation = accountGenerationRef.current;
    const mutation = ++appearanceMutationRef.current;
    const previous = data?.profile;
    if (!previous) return;
    const keys = Object.keys(appearance) as (keyof typeof appearance)[];
    clearFeedback();
    setData((current) => current?.profile ? { ...current, profile: { ...current.profile, ...appearance } } : current);
    void api("update-preferences", appearance).then(() => {
      if (generation === accountGenerationRef.current && mutation === appearanceMutationRef.current) setNotice("Your vibe is saved.");
    }).catch((cause) => {
      if (generation !== accountGenerationRef.current || mutation !== appearanceMutationRef.current) return;
      setData((current) => {
        if (!current?.profile) return current;
        const rollback = Object.fromEntries(keys
          .filter((key) => current.profile?.[key] === appearance[key])
          .map((key) => [key, previous[key]])) as Partial<Profile>;
        return { ...current, profile: { ...current.profile, ...rollback } };
      });
      setError(cause instanceof Error ? cause.message : "Couldn't save that appearance setting.");
    });
  }

  async function authenticate(event: FormEvent) {
    accountGenerationRef.current++;
    const generation = accountGenerationRef.current;
    event.preventDefault(); setBusy(true); clearFeedback();
    try {
      if (authMode === "signup") {
        if (!/^[a-z0-9_]{3,20}$/i.test(username.trim())) throw new Error("Choose a username with 3–20 letters, numbers, or underscores.");
        const signup = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "signup", username, email, password, name }) });
        const result = await signup.json();
        if (!signup.ok) throw new Error(result.error || "Could not create your account.");
      } else if (authMode === "reset" && recovery) {
        await appwrite("/account/recovery", "PUT", { userId: recovery.userId, secret: recovery.secret, password });
        if (generation !== accountGenerationRef.current) return;
        setNotice("Password updated. Sign in with your new password."); setAuthMode("login"); setPassword(""); setRecovery(null); setBusy(false); return;
      } else if (authMode === "recover") {
        await appwrite("/account/recovery", "POST", { email, url: `${window.location.origin}/` });
        if (generation !== accountGenerationRef.current) return;
        setNotice("If the address is registered, a recovery link is on its way."); setBusy(false); return;
      } else {
        const login = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
        const result = await login.json();
        if (!login.ok) throw new Error(result.error || "Sign-in failed.");
      }
      if (generation !== accountGenerationRef.current) return;
      await refresh();
    } catch (e) {
      if (generation === accountGenerationRef.current) setError(e instanceof Error ? e.message : "Sign-in failed.");
    }
    finally { if (generation === accountGenerationRef.current) setBusy(false); }
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault(); if (!selected || !draft.trim()) return;
    const conversation = selected;
    const generation = accountGenerationRef.current;
    const body = draft.trim();
    const optimisticId = crypto.randomUUID().replaceAll("-", "").slice(0, 32);
    const optimisticMessage: Message = { $id: optimisticId, body, createdAt: new Date().toISOString(), isMine: true, senderUsername: data?.profile?.username, pending: true };
    recentlySentMessagesRef.current.set(optimisticId, {
      conversationId: conversation.$id,
      message: optimisticMessage,
      expiresAt: Date.now() + 30_000,
    });
    setDraft("");
    setError("");
    stickToBottomRef.current = true;
    setShowJumpToLatest(false);
    setAnimatedMessageIds((current) => new Set([...current, optimisticId].slice(-100)));
    setMessages((current) => [...current, optimisticMessage]);
    window.requestAnimationFrame(() => scrollMessagesToLatest("smooth"));
    try {
      const result = await api("send-message", { conversationId: conversation.$id, body, clientMessageId: optimisticId }) as { message: Message };
      if (generation !== accountGenerationRef.current) return;
      recentlySentMessagesRef.current.delete(optimisticId);
      knownMessageIdsRef.current.add(result.message.$id);
      recentlySentMessagesRef.current.set(result.message.$id, {
        conversationId: conversation.$id,
        message: result.message,
        expiresAt: Date.now() + 30_000,
      });
      setData((current) => current ? {
        ...current,
        conversations: current.conversations.map((item) => item.$id === conversation.$id
          ? { ...item, preview: body.slice(0, 90), lastMessageMine: true, lastMessageAt: result.message.createdAt, unreadCount: 0 }
          : item),
      } : current);
      if (selectedConversationIdRef.current === conversation.$id) {
        setMessages((current) => [...current.filter((message) => message.$id !== optimisticId && message.$id !== result.message.$id), result.message]
          .sort((first, second) => Date.parse(first.createdAt) - Date.parse(second.createdAt)).slice(-messageCacheLimit));
        setAnimatedMessageIds((current) => new Set([...current, result.message.$id].slice(-100)));
        window.requestAnimationFrame(() => scrollMessagesToLatest("smooth"));
      }
      if (activeAccountIdRef.current) {
        const key = messageCacheKey(activeAccountIdRef.current, conversation.$id);
        const cached = readLocalCache<Message[]>(key) || [];
        writeLocalCache(key, [...cached.filter((message) => message.$id !== result.message.$id), result.message].slice(-messageCacheLimit));
      }
    } catch (e) {
      if (generation === accountGenerationRef.current) {
        recentlySentMessagesRef.current.delete(optimisticId);
        if (selectedConversationIdRef.current === conversation.$id) setMessages((current) => current.filter((message) => message.$id !== optimisticId));
        setError(e instanceof Error ? e.message : "Message failed.");
        setDraft((current) => current || body);
      }
    } finally {
      if (generation === accountGenerationRef.current && selectedConversationIdRef.current === conversation.$id) {
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => composerInputRef.current?.focus({ preventScroll: true })));
      }
    }
  }

  async function leaveSelectedGroup() {
    if (!selected || selected.kind !== "group") return;
    const confirmed = await requestConfirmation({
      kind: "confirm",
      title: "Leave this group?",
      message: "You’ll lose access to this group’s conversations.",
      confirmLabel: "Leave group",
      destructive: true,
    });
    if (!confirmed) return;
    await act(async () => {
      await api("leave-group", { conversationId: selected.$id });
      setSelected(null);
      setMessages([]);
    }, "You left the group.");
  }

  async function disbandSelectedGroup() {
    if (!selected || selected.kind !== "group" || selected.ownerId !== data?.user.id) return;
    const confirmed = await requestConfirmation({
      kind: "confirm",
      title: `Disband ${selected.title || "this group"}?`,
      message: "This removes the group, its messages, and its invitations for everyone.",
      confirmLabel: "Disband group",
      destructive: true,
    });
    if (!confirmed) return;
    await act(async () => {
      await api("disband-group", { conversationId: selected.$id });
      setSelected(null);
      setMessages([]);
    }, "Group disbanded.");
  }

  async function blockFriend(userId: string) {
    const confirmed = await requestConfirmation({
      kind: "confirm",
      title: "Block this person?",
      message: "Your private chat access with this person will be revoked.",
      confirmLabel: "Block person",
      destructive: true,
    });
    if (confirmed) await act(() => api("block", { userId }), "This person is blocked.");
  }

  async function inviteIntoSelectedGroup() {
    const conversation = selected;
    if (!conversation || conversation.kind !== "group") return;
    const term = await requestText({
      kind: "text",
      title: "Invite someone",
      message: "Enter their username or platform UID.",
      inputLabel: "Username or platform UID",
      placeholder: "Username or UID",
      confirmLabel: "Find person",
      maxLength: 80,
    });
    if (!term?.trim()) return;
    const generation = accountGenerationRef.current;
    try {
      const result = await api("search", { term: term.trim() });
      if (generation !== accountGenerationRef.current) return;
      const person = result.results?.[0];
      if (!person) throw new Error("No user found. Search by their exact username or UID.");
      await act(() => api("invite-group", { conversationId: conversation.$id, userId: person.userId }), "Invite sent.");
    } catch (cause) {
      if (generation === accountGenerationRef.current) setError(cause instanceof Error ? cause.message : "Couldn’t send the invite.");
    }
  }

  async function reportConversation() {
    const conversation = selected;
    if (!conversation) return;
    const reason = await requestText({
      kind: "text",
      title: "Report conversation",
      message: "Tell us what happened. Reports are reviewed privately.",
      inputLabel: "Reason for report",
      placeholder: "Describe what happened",
      confirmLabel: "Send report",
      maxLength: 500,
    });
    if (reason?.trim()) await act(() => api("report", { conversationId: conversation.$id, reason: reason.trim() }), "Report submitted.");
  }

  const friends = useMemo(() => (data?.friends || []).map((edge) => edge.from === data?.user.id ? edge.to : edge.from), [data]);
  const conversations = data?.conversations || [];
  const friendConvos = conversations.filter((c) => c.kind === "private");
  const groupConvos = conversations.filter((c) => c.kind === "group");
  const filteredConvos = friendConvos.filter((conversation) => {
    const matchesText = `${conversation.title || ""} ${conversation.preview || ""}`.toLowerCase().includes(inboxQuery.trim().toLowerCase());
    return matchesText && (inboxFilter === "all" || conversation.unreadCount > 0);
  });
  const sectionTitle: Record<Section, string> = { Chats: "Chats", Friends: "Friends", Groups: "Groups", Invitations: "Invitations", Profile: "Profile" };
  const sectionCopy: Record<Section, string> = {
    Chats: "Your private conversations.",
    Friends: "People you’ve connected with.",
    Groups: "Conversations with your groups.",
    Invitations: "Requests and group invitations.",
    Profile: "Manage your account and appearance.",
  };
  if (loading) return <div className="splash"><div className="brand-mark">a</div><div className="loader" /><span>Opening your quiet space</span></div>;
  if (!data) return <main className="auth-shell">
    <FeedbackToast error={error} notice={notice} onDismiss={clearFeedback} />
    <div className="auth-card">
      <div className="brand-lockup"><div className="brand-mark">a</div><span>afterhours</span></div>
      <div className="auth-copy"><div className="eyebrow"><i /> A quieter kind of connection</div><h1>{authMode === "signup" ? "Find your people." : authMode === "recover" || authMode === "reset" ? "Back to your space." : "Say what you\nneed to say."}</h1><p>Real conversations. No names attached.</p></div>
      <form className="auth-form" onSubmit={authenticate}>
        {authMode === "signup" && <label>Your name <input value={name} onChange={(e) => setName(e.target.value)} placeholder="What should we call you?" autoComplete="name" /></label>}
        {authMode === "signup" && <label>Username <input required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. nightowl_7" autoComplete="username" /></label>}
        {authMode === "recover" && <label>Email address <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></label>}
        {authMode === "signup" && <label>Email for password recovery <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></label>}
        {authMode === "login" && <label>Username <input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Your username" autoComplete="username" /></label>}
        {authMode !== "recover" && <label>Password <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={authMode === "reset" ? "Choose a new password" : "At least 8 characters"} autoComplete={authMode === "signup" || authMode === "reset" ? "new-password" : "current-password"} /></label>}
        <button className="primary-btn full" disabled={busy}>{busy ? "Please wait…" : authMode === "signup" ? "Create your account" : authMode === "recover" ? "Send recovery link" : authMode === "reset" ? "Update password" : "Sign in"}<span>↗</span></button>
      </form>
      {authMode === "login" && <button className="forgot standalone-forgot" onClick={() => { setAuthMode("recover"); setError(""); }}>Forgot password?</button>}
      <div className="auth-footer">{authMode === "login" ? <>New here? <button onClick={() => { setAuthMode("signup"); setError(""); }}>Create an account</button></> : <button onClick={() => { setAuthMode("login"); setError(""); }}>← Back to sign in</button>}</div>
      <p className="privacy-line">Your identity stays yours. Messages never show who sent them.</p>
    </div>
    <PwaInstall visible />
  </main>;

  return <main className="app-shell">
    <aside className="sidebar">
      <div className="brand-lockup"><div className="brand-mark">a</div><span>afterhours</span></div>
      <div className="workspace-label">YOUR CORNER <span className="live-dot" /></div>
      <nav>{navItems.map((item) => <button key={item} className={`nav-item ${section === item ? "active" : ""}`} onClick={() => { setSection(item); if (item !== "Chats") setSelected(null); }}><span className="nav-icon"><Icon name={icons[item]} size={19} /></span>{item}{item === "Invitations" && ((data.requests.length + data.invitations.length) > 0) && <small>{data.requests.length + data.invitations.length}</small>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="trust-card"><span className="trust-icon"><Icon name="shield" size={17} /></span><div><b>Your words stay yours.</b><p>Chats are anonymous by design.</p></div></div><button className="user-menu" onClick={() => setSection("Profile")}><Avatar className="avatar self" image={data.profile?.avatarImage} fallback={data.profile?.username?.slice(0, 1).toUpperCase() || "?"} /><div className="user-label"><b>{data.profile ? `@${data.profile.username}` : "Finish profile"}</b><span>Private account</span></div><span className="more"><Icon name="more" size={19} /></span></button><button className="subtle-btn sidebar-signout" onClick={() => void signOut()}><Icon name="logout" size={16} /> Sign out</button></div>
    </aside>
    <section className="main-area">
      <FeedbackToast error={error} notice={notice} onDismiss={clearFeedback} />
      <header className="topbar"><div className="mobile-brand"><div className="brand-mark">a</div><span>afterhours</span></div><div className="top-context"><span className="status-pip" /> Private conversations</div><button className="top-avatar" aria-label="Open profile" onClick={() => setSection("Profile")}><Avatar className="top-avatar-image" image={data.profile?.avatarImage} fallback={data.profile?.username?.slice(0, 1).toUpperCase() || "?"} /></button></header>
      <div className="content-grid">
        <section className={`list-pane ${selected ? "mobile-hidden" : ""}`}>
          <div className="page-heading"><div><div className="eyebrow">HEY{data.profile ? `, @${data.profile.username}` : " THERE"} <i /></div><h1>{sectionTitle[section]}</h1><p>{sectionCopy[section]}</p></div><span className="date-chip">ANON BY DEFAULT</span></div>
          {section === "Profile" ? <div className="profile-settings">
            {data.profile && <section className="appearance-panel rounded-3xl p-5 transition-all duration-300 motion-safe:hover:-translate-y-1">
              <div className="appearance-heading"><span className="appearance-kicker"><Icon name="spark" size={15} /> YOUR SPACE, YOUR RULES</span><h2>Make it feel like you.</h2><p>Switch the vibe any time. Your look follows your account.</p></div>
              <div className="setting-row"><div><b>Color mode</b><span>Choose light or late-night</span></div><div className="mode-switch"><button type="button" aria-pressed={data.profile.themeMode !== "dark"} className={data.profile.themeMode !== "dark" ? "active" : ""} onClick={() => updateAppearance({ themeMode: "light" })}><Icon name="sun" size={17} /> Light</button><button type="button" aria-pressed={data.profile.themeMode === "dark"} className={data.profile.themeMode === "dark" ? "active" : ""} onClick={() => updateAppearance({ themeMode: "dark" })}><Icon name="moon" size={17} /> Dark</button></div></div>
              <div className="setting-row accent-setting"><div><b>Pick your accent</b><span>Every detail gets your color</span></div><div className="accent-options">{accentColors.map((color) => <button key={color} type="button" className={`accent-swatch ${data.profile?.accentColor === color ? "active" : ""}`} style={{ "--swatch": color } as CSSProperties} aria-label={`Set accent color ${color}`} aria-pressed={data.profile?.accentColor === color} onClick={() => updateAppearance({ accentColor: color })} />)}
                <label className="color-picker" title="Choose any accent color"><input aria-label="Choose a custom accent color" type="color" value={data.profile.accentColor || accentColors[0]} onChange={(event) => updateAppearance({ accentColor: event.target.value })} /><Icon name="plus" size={16} /></label>
              </div></div>
              <div className="background-setting"><div><b>Chat wallpaper</b><span>Your photo sets the mood and picks a matching accent.</span></div>
                {data.profile.chatBackground && <div className="background-preview" style={{ backgroundImage: `url("${mediaUrl(data.profile.chatBackground)}")` }}><span><Icon name="image" size={15} /> YOUR CHAT VIBE</span></div>}
                <label className="upload-button background-upload"><Icon name="image" size={17} /><span>{data.profile.chatBackground ? "Change wallpaper" : "Choose a wallpaper"}</span><input type="file" accept="image/*" disabled={busy} onChange={(event) => { void saveImage(event.target.files?.[0], "chatBackground"); event.currentTarget.value = ""; }} /></label>
                {data.profile.chatBackground && <button className="remove-background" disabled={busy} onClick={() => updateAppearance({ chatBackground: "" })}><Icon name="trash" size={15} /> Remove</button>}
              </div>
            </section>}
            <PwaInstall visible />
            <section className="profile-card">
              <Avatar className="profile-avatar" image={data.profile?.avatarImage} fallback={data.profile?.username?.slice(0, 1).toUpperCase() || "✳"} />
              <h2>{data.profile ? `@${data.profile.username}` : "Choose your username"}</h2><p>{data.user.email}</p>
              <label className="upload-button"><Icon name="camera" size={17} /><span>{data.profile?.avatarImage ? "Change profile photo" : "Add a profile photo"}</span><input type="file" accept="image/*" disabled={!data.profile || busy} onChange={(event) => { void saveImage(event.target.files?.[0], "avatarImage"); event.currentTarget.value = ""; }} /></label>
              {data.profile?.avatarImage && <button className="remove-background remove-avatar" disabled={busy} onClick={() => updateAppearance({ avatarImage: "" })}><Icon name="trash" size={15} /> Remove photo</button>}
              <div className="uid-row"><span>PLATFORM UID</span><code>{data.user.id}</code></div>
              <form className="inline-form" onSubmit={(e) => { e.preventDefault(); act(() => api("create-profile", { username }), data.profile ? "Username updated." : "Your username is ready."); }}><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. nightowl_7" minLength={3} maxLength={20} /><button className="primary-btn" disabled={busy}>{data.profile ? "Update username" : "Save username"}</button></form>
            </section>
            <button className="subtle-btn profile-signout" onClick={() => void signOut()}><Icon name="logout" size={16} /> Sign out</button>
          </div> : <>
            {section === "Chats" ? <div className="inbox-controls"><label className="inbox-search"><Icon name="search" size={18} /><input aria-label="Search your conversations" value={inboxQuery} onChange={(e) => setInboxQuery(e.target.value)} placeholder="Search conversations" /><kbd>⌘ K</kbd></label><div className="inbox-filters"><button className={inboxFilter === "all" ? "active" : ""} onClick={() => setInboxFilter("all")}>All chats</button><button className={inboxFilter === "unread" ? "active" : ""} onClick={() => setInboxFilter("unread")}>Unread{friendConvos.filter((c) => c.unreadCount > 0).length > 0 && <span>{friendConvos.filter((c) => c.unreadCount > 0).length}</span>}</button><button className="discover-link" onClick={() => setSection("Friends")}><Icon name="plus" size={16} /> Find friends</button></div><div className="section-title inbox-section-title">MESSAGES <span>{filteredConvos.length}</span></div></div> : <label className="search-wrap"><Icon name="search" size={18} /><input aria-label="Search by username or platform UID" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Find someone by @username or UID" /><kbd>⌘ K</kbd></label>}
            {section !== "Chats" && term && <div className="search-results">{searchResults.length ? searchResults.map((person) => <div className="search-result" key={person.userId}><div className="avatar">✳</div><div className="search-person"><b>@{person.username}</b><small>{person.userId}</small></div><button className="mini-btn" disabled={busy} onClick={() => act(() => api("friend-request", { userId: person.userId }), "Friend request sent.")}>Add friend</button></div>) : <div className="search-empty">No matching people yet.</div>}</div>}
            {section === "Chats" && <><div className="conversation-list">{filteredConvos.map((c) => <ConversationRow key={c.$id} conversation={c} onClick={() => loadMessages(c)} active={selected?.$id === c.$id} />)}</div>{friendConvos.length === 0 ? <Empty icon="chat" title="Your inbox is ready" copy="Find a friend and start a conversation. Your private chats will appear here." /> : filteredConvos.length === 0 ? <Empty icon="search" title={inboxFilter === "unread" ? "You’re all caught up" : "No chats match that search"} copy={inboxFilter === "unread" ? "New messages will show up here." : "Try another name or message."} /> : null}</>}
            {section === "Friends" && <><div className="section-title">FRIENDS <span>{friends.length}</span></div>{friends.length ? friends.map((id) => <FriendRow key={id} id={id} username={data.friendUsernames?.[id]} onBlock={() => void blockFriend(id)} onStart={() => act(async () => { const r = await api("open-private", { userId: id }); await refresh(); await loadMessages(r.conversation); }, "Conversation opened.")} />) : <Empty icon="friends" title="Your circle starts here" copy="Search for someone by username or UID to send a friend request." />}{data.requests.length > 0 && <><div className="section-title spaced">PENDING REQUESTS <span>{data.requests.length}</span></div>{data.requests.map((r) => <div className="request-row" key={r.$id}><div className="avatar"><Icon name="spark" size={18} /></div><div className="search-person"><b>Someone found you</b><small>Anonymous profile · {r.from.slice(0, 8)}…</small></div><button className="mini-btn" onClick={() => act(() => api("respond-friend", { id: r.$id, accept: true }), "Friend request accepted.")}>Accept</button><button className="icon-btn" aria-label="Decline request" onClick={() => act(() => api("respond-friend", { id: r.$id, accept: false }))}><Icon name="close" size={16} /></button></div>)}</>}</>}
            {section === "Groups" && <><form className="create-group" onSubmit={(e) => { e.preventDefault(); act(async () => { await api("create-group", { title: groupName }); setGroupName(""); }, "Your group is ready."); }}><input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Name a new group" maxLength={48} /><button className="primary-btn" disabled={busy || !groupName.trim()}><Icon name="plus" size={16} /> Create group</button></form><div className="section-title">YOUR GROUPS <span>{groupConvos.length}</span></div>{groupConvos.length ? groupConvos.map((c) => <ConversationRow key={c.$id} conversation={c} onClick={() => loadMessages(c)} active={selected?.$id === c.$id} />) : <Empty icon="groups" title="Nothing but room to talk" copy="Create a group for the conversations you want to have." />}</>}
            {section === "Invitations" && <>{data.invitations.length + data.requests.length === 0 ? <Empty icon="invitations" title="No invitations right now" copy="New requests and group invites will show up here." /> : <>{data.requests.map((r) => <div className="request-row" key={r.$id}><div className="avatar"><Icon name="spark" size={18} /></div><div className="search-person"><b>Friend request</b><small>From UID {r.from.slice(0, 8)}…</small></div><button className="mini-btn" onClick={() => act(() => api("respond-friend", { id: r.$id, accept: true }))}>Accept</button><button className="icon-btn" onClick={() => act(() => api("respond-friend", { id: r.$id, accept: false }))}><Icon name="close" size={16} /></button></div>)}{data.invitations.map((inv) => <div className="request-row" key={inv.$id}><div className="avatar group"><Icon name="groups" size={17} /></div><div className="search-person"><b>Group invitation</b><small>UID {inv.from.slice(0, 8)}… invited you</small></div><button className="mini-btn" onClick={() => act(() => api("respond-invite", { id: inv.$id, accept: true }), "You joined the group.")}>Accept</button><button className="icon-btn" onClick={() => act(() => api("respond-invite", { id: inv.$id, accept: false }))}><Icon name="close" size={16} /></button></div>)}</>}</>}
          </>}
          {!data.profile && <div className="profile-nudge"><Icon name="spark" size={18} /><p>Claim a username before you start connecting.</p><button onClick={() => setSection("Profile")}>Set up profile <Icon name="arrow-up-right" size={15} /></button></div>}
        </section>
        <section className={`chat-pane ${selected ? "show-chat" : ""}`}>
          {selected ? <>
            <div className="chat-header">
              <button className="back-mobile" aria-label="Back to chats" onClick={() => setSelected(null)}><Icon name="arrow-left" size={19} /></button>
              <div className="chat-ident">
                <div className={`avatar chat-header-avatar ${selected.kind === "group" ? "group" : ""}`}>{selected.kind === "group" ? "◫" : selected.title?.slice(0, 1).toUpperCase() || "✳"}</div>
                <div>
                  <b>{selected.kind === "group" ? selected.title : `@${selected.title || "friend"}`}</b>
                  <span>{selected.kind === "group" ? "Group conversation" : "Friends · private conversation"}</span>
                </div>
              </div>
              <div className="chat-tools">
                {selected.kind === "group" && <>
                  <button className="icon-btn" title="Invite someone" aria-label="Invite someone" onClick={() => void inviteIntoSelectedGroup()}><Icon name="plus" size={18} /></button>
                  <button className="icon-btn" title="Leave group" aria-label="Leave group" onClick={leaveSelectedGroup}><Icon name="arrow-up-right" size={17} /></button>
                  {selected.ownerId === data.user.id && <button className="icon-btn group-destructive" title="Disband group for everyone" aria-label="Disband group for everyone" onClick={disbandSelectedGroup}><Icon name="trash" size={17} /></button>}
                </>}
                <button className="icon-btn" title="Report conversation" aria-label="Report conversation" onClick={() => void reportConversation()}><Icon name="flag" size={17} /></button>
              </div>
            </div>
            <div
              className="messages-area"
              ref={messagesAreaRef}
              onScroll={handleMessagesScroll}
              style={data.profile?.chatBackground ? {
                backgroundImage: `linear-gradient(var(--chat-wash), var(--chat-wash)), url("${mediaUrl(data.profile.chatBackground)}")`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              } : undefined}
            >
              {messages.length ? messages.map((m) => (
                <div className={`message-row ${m.isMine ? "mine" : ""} ${animatedMessageIds.has(m.$id) ? "new-message" : ""}`} key={m.$id}>
                  <div className="message-avatar">{selected.kind === "group" ? "✳" : (m.senderUsername || (m.isMine ? data.profile?.username : selected.title) || "f").slice(0, 1).toUpperCase()}</div>
                  <div className="message-body">
                    {selected.kind === "private" && <div className="message-label">@{m.senderUsername || (m.isMine ? data.profile?.username : selected.title) || "friend"}</div>}
                    <div className="bubble">{m.body}</div>
                    <time>{new Date(m.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>
                  </div>
                  <button className="message-delete" type="button" aria-label="Delete message for me" title="Delete for me" disabled={m.pending || deletingMessageId === m.$id} onClick={() => void deleteMessageForMe(m)}><Icon name="trash" size={15} /></button>
                </div>
              )) : <div className="chat-empty"><span>✳</span><h3>First message energy.</h3><p>Keep it real, keep it kind.</p></div>}
            </div>
            {showJumpToLatest && <button className="jump-to-latest" onClick={() => {
              stickToBottomRef.current = true;
              scrollMessagesToLatest("smooth");
            }}><Icon name="arrow-down" size={17} /> Jump to latest</button>}
            <form className="composer" onSubmit={sendMessage}>
              <button className="composer-emoji" type="button" aria-label="Add a purple heart" onClick={() => setDraft((current) => `${current}💜`)}><Icon name="heart" size={18} /></button>
              <input ref={composerInputRef} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a message…" aria-label="Write a message" maxLength={2000} />
              <span className="char-count">{draft.length}/2000</span>
              <button className="send-btn" type="submit" aria-label="Send message" disabled={!draft.trim()}><Icon name="send" size={18} /></button>
            </form>
            <div className="composer-foot">{selected.kind === "group" ? "Your name stays hidden in this group" : "Just you and your friend in this chat"} <span>✦</span></div>
          </> : <div className="chat-welcome"><div className="welcome-orbit"><span><Icon name="chat" size={22} /></span><i /><i /><i /></div><h2>Select a conversation</h2><p>Choose a chat from the list, or find a friend to message.</p><button className="text-link" onClick={() => setSection("Friends")}>Find friends <span>↗</span></button></div>}
        </section>
      </div>
      {dialog && <div className="dialog-backdrop" onMouseDown={(event) => {
        if (event.target === event.currentTarget) resolveDialog(dialog.kind === "confirm" ? false : null);
      }}>
        <section
          className="app-dialog"
          role={dialog.kind === "confirm" ? "alertdialog" : "dialog"}
          aria-modal="true"
          aria-labelledby="app-dialog-title"
          aria-describedby="app-dialog-message"
          onKeyDown={(event) => {
            if (event.key === "Escape") resolveDialog(dialog.kind === "confirm" ? false : null);
            if (event.key === "Enter" && dialog.kind === "text" && !event.shiftKey) {
              event.preventDefault();
              resolveDialog(dialogValue.trim() || null);
            }
          }}
        >
          <div className="dialog-mark"><Icon name={dialog.kind === "confirm" ? "shield" : "spark"} size={19} /></div>
          <h2 id="app-dialog-title">{dialog.title}</h2>
          <p id="app-dialog-message">{dialog.message}</p>
          {dialog.kind === "text" && <textarea
            className="dialog-field"
            aria-label={dialog.inputLabel}
            placeholder={dialog.placeholder}
            value={dialogValue}
            maxLength={dialog.maxLength}
            rows={dialog.maxLength > 100 ? 4 : 1}
            autoFocus
            onChange={(event) => setDialogValue(event.target.value)}
          />}
          <div className="dialog-actions">
            <button type="button" onClick={() => resolveDialog(dialog.kind === "confirm" ? false : null)}>Cancel</button>
            <button
              type="button"
              className={dialog.kind === "confirm" && dialog.destructive ? "dialog-danger" : "dialog-primary"}
              disabled={dialog.kind === "text" && !dialogValue.trim()}
              onClick={() => resolveDialog(dialog.kind === "confirm" ? true : dialogValue.trim() || null)}
            >{dialog.kind === "confirm" ? dialog.confirmLabel : dialog.confirmLabel}</button>
          </div>
        </section>
      </div>}
      <nav className="mobile-nav">{mobileNavItems.map((item) => <button key={item} onClick={() => { setSection(item); setSelected(null); }} className={section === item ? "active" : ""}><span><Icon name={icons[item]} size={20} /></span>{item}</button>)}</nav>
    </section>
  </main>;
}

function ConversationRow({ conversation, onClick, active }: { conversation: Conversation; onClick: () => void; active: boolean }) {
  const name = conversation.kind === "group" ? conversation.title || "Group chat" : conversation.title || "Friend";
  const time = conversation.lastMessageAt ? new Date(conversation.lastMessageAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
  return <button className={`conversation-row inbox-row ${active ? "selected" : ""}`} onClick={onClick}><div className={`avatar inbox-avatar ${conversation.kind === "group" ? "group" : ""}`}>{conversation.kind === "group" ? "◫" : name.slice(0, 1).toUpperCase()}</div><div className="conversation-info"><b>{conversation.kind === "group" ? name : `@${name}`}</b><span>{conversation.lastMessageMine ? "You: " : ""}{conversation.preview || (conversation.kind === "group" ? "Group space · anonymous" : "Start a conversation")}</span></div><div className="inbox-row-meta">{time && <time>{time}</time>}{conversation.unreadCount > 0 ? <span className="unread-badge">{conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}</span> : <small>{conversation.kind === "group" ? "GROUP" : ""}</small>}</div></button>;
}
function FriendRow({ id, username, onStart, onBlock }: { id: string; username?: string; onStart: () => void; onBlock: () => void }) {
  const displayName = username || id.slice(0, 10);
  return <div className="friend-row friend-row-card"><button className="friend-open" onClick={onStart} aria-label={`Open private chat with @${displayName}`}><div className="avatar inbox-avatar">{displayName.slice(0, 1).toUpperCase() || "✳"}</div><div className="search-person"><b>@{displayName}</b><small>Your friend · tap to open chat</small></div><span className="friend-open-icon">↗</span></button><button className="icon-btn" title="Block person" aria-label="Block person" onClick={onBlock}>⊘</button></div>;
}
function Empty({ icon, title, copy }: { icon: IconName; title: string; copy: string }) { return <div className="empty-state"><div className="empty-icon"><Icon name={icon} size={21} /></div><h3>{title}</h3><p>{copy}</p></div>; }
function FeedbackToast({ error, notice, onDismiss }: { error: string; notice: string; onDismiss: () => void }) {
  const message = error || notice;
  if (!message) return null;
  return <div className={`feedback-toast ${error ? "is-error" : "is-success"}`} role={error ? "alert" : "status"} aria-live={error ? "assertive" : "polite"} aria-atomic="true">
    <span className="feedback-mark"><Icon name={error ? "close" : "spark"} size={17} /></span>
    <span className="feedback-message">{message}</span>
    <button type="button" aria-label="Dismiss notification" onClick={onDismiss}><Icon name="close" size={16} /></button>
  </div>;
}
function Avatar({ image, fallback, className }: { image?: string; fallback: string; className: string }) {
  return <div className={className} style={image ? { backgroundImage: `url("${mediaUrl(image)}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>{image ? "" : fallback}</div>;
}
