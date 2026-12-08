"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import type { SocialPost } from "@/lib/appwrite/server";
import { getCachedSocialFeed, saveCachedSocialFeed } from "@/lib/offline/db";

export function PostText({ text }: Readonly<{ text: string }>) {
  const parts = text.split(/([#@][A-Za-z0-9_]{1,40})/g);
  return (
    <p>
      {parts.map((part, index) => {
        if (/^#[A-Za-z0-9_]{1,40}$/.test(part)) {
          return <Link key={`${part}-${index}`} className="post-tag" href={`/search?q=${encodeURIComponent(part)}`}>{part}</Link>;
        }
        if (/^@[A-Za-z0-9_]{3,24}$/.test(part)) {
          return <Link key={`${part}-${index}`} className="post-tag" href={`/search?q=${encodeURIComponent(part)}`}>{part}</Link>;
        }
        return <span key={`${part}-${index}`}>{part}</span>;
      })}
    </p>
  );
}

export function SocialFeed({ initialPosts, ownUserId }: Readonly<{ initialPosts: SocialPost[]; ownUserId?: string }>) {
  const [posts, setPosts] = useState(initialPosts);
  const [feed, setFeed] = useState<"for-you" | "following">("for-you");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [replyingPostId, setReplyingPostId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [replies, setReplies] = useState<Record<string, SocialPost[]>>({});
  const [quotingPostId, setQuotingPostId] = useState<string | null>(null);
  const [quoteBody, setQuoteBody] = useState("");
  const [sharingPostId, setSharingPostId] = useState<string | null>(null);
  const [shareKind, setShareKind] = useState<"chat" | "group">("chat");
  const [shareTargetId, setShareTargetId] = useState("");
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [pollMode, setPollMode] = useState(false);
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [audience, setAudience] = useState<"everyone" | "followers">("everyone");
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("spam");
  const [reportDetails, setReportDetails] = useState("");

  useEffect(() => {
    if (initialPosts.length > 0) {
      void saveCachedSocialFeed("for-you", initialPosts);
    }
  }, [initialPosts]);

  async function load(nextFeed = feed, before?: string) {
    setLoading(true); setError("");
    if (!navigator.onLine && !before) {
      const cached = await getCachedSocialFeed(nextFeed);
      setPosts(cached);
      setLoading(false);
      return;
    }
    try {
      const query = new URLSearchParams({ feed: nextFeed });
      if (before) query.set("before", before);
      const response = await fetch(`/api/social?${query}`, { cache: "no-store", credentials: "same-origin" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The feed is unavailable.");
      if (!before) void saveCachedSocialFeed(nextFeed, data.posts);
      setPosts((current) => before ? [...current, ...data.posts.filter((post: SocialPost) => !current.some((item) => item.id === post.id))] : data.posts);
    } catch (cause) {
      if (!before) {
        const cached = await getCachedSocialFeed(nextFeed);
        if (cached.length > 0) { setPosts(cached); return; }
      }
      setError(cause instanceof Error ? cause.message : "The feed is unavailable.");
    } finally { setLoading(false); }
  }

  async function changeFeed(value: "for-you" | "following") {
    setFeed(value); await load(value);
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedOptions = pollOptions.map((option) => option.trim()).filter(Boolean);
    if (!body.trim() || busy) return;
    if (pollMode && (cleanedOptions.length < 2 || pollOptions.length > 6 || pollOptions.some((option) => option.trim().length > 80))) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/social", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pollMode ? { body, postType: "poll", pollOptions: cleanedOptions, audience } : { body, audience }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Your post could not be published.");
      setBody("");
      setPollMode(false);
      setPollOptions(["", ""]);
      setAudience("everyone");
      setPosts((current) => [data.post, ...current]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Your post could not be published."); }
    finally { setBusy(false); }
  }

  async function loadReplies(postId: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/social?replies=${encodeURIComponent(postId)}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Replies could not be loaded.");
      setReplies((current) => ({ ...current, [postId]: data.replies }));
      setReplyingPostId((current) => current === postId ? null : postId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Replies could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  async function publishReply(event: FormEvent<HTMLFormElement>, postId: string) {
    event.preventDefault();
    if (!replyBody.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/social", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: replyBody, parentPostId: postId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The reply could not be published.");
      setReplies((current) => ({
        ...current,
        [postId]: [...(current[postId] ?? []), data.post],
      }));
      setReplyBody("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The reply could not be published.");
    } finally {
      setBusy(false);
    }
  }

  async function follow(userId: string) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/social/follow/${userId}`, { method: "POST", credentials: "same-origin" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not follow this account.");
      setPosts((current) => current.map((post) => post.ownerId === userId ? { ...post, followStatus: data.status } : post));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not follow this account."); }
    finally { setBusy(false); }
  }

  async function unfollow(userId: string) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/social/follow/${userId}`, { method: "DELETE", credentials: "same-origin" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not unfollow this account.");
      setPosts((current) => current.map((post) => post.ownerId === userId ? { ...post, followStatus: data.status } : post));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not unfollow this account."); }
    finally { setBusy(false); }
  }

  async function toggleLike(postId: string) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/social/like/${encodeURIComponent(postId)}`, { method: "POST", credentials: "same-origin" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update like.");
      setPosts((current) => current.map((post) => post.id === postId ? { ...post, likedByMe: data.liked, likeCount: data.likeCount } : post));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update like."); }
    finally { setBusy(false); }
  }

  async function toggleBookmark(postId: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/social/bookmarks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update bookmark.");
      setPosts((current) => current.map((post) => post.id === postId ? { ...post, bookmarkedByMe: data.bookmarked } : post));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update bookmark.");
    } finally {
      setBusy(false);
    }
  }

  async function votePoll(postId: string, pollId: string, optionIndex: number) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/social/poll/${encodeURIComponent(pollId)}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optionIndex }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Your vote could not be recorded.");
      setPosts((current) => current.map((post) => post.id === postId ? { ...post, poll: data.poll } : post));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your vote could not be recorded.");
    } finally {
      setBusy(false);
    }
  }

  async function repost(postId: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/social", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: "", parentPostId: postId, postType: "repost" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The post could not be reposted.");
      setPosts((current) => [data.post, ...current.filter((post) => !(post.postType === "repost" && post.parentPostId === postId && post.ownerId === ownUserId))]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The post could not be reposted.");
    } finally {
      setBusy(false);
    }
  }

  async function publishQuote(event: FormEvent<HTMLFormElement>, postId: string) {
    event.preventDefault();
    if (!quoteBody.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/social", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: quoteBody, parentPostId: postId, postType: "quote" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The quote post could not be published.");
      setPosts((current) => [data.post, ...current]);
      setQuotingPostId(null);
      setQuoteBody("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The quote post could not be published.");
    } finally {
      setBusy(false);
    }
  }

  async function sharePost(event: FormEvent<HTMLFormElement>, postId: string) {
    event.preventDefault();
    if (shareTargetId.length !== 10 || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/social/share", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, targetKind: shareKind, targetId: shareTargetId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The post could not be shared.");
      setSharingPostId(null);
      setShareTargetId("");
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The post could not be shared.");
    } finally {
      setBusy(false);
    }
  }

  async function removePost(postId: string) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/social", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete this post.");
      setPosts((current) => current.filter((post) => post.id !== postId));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete this post."); }
    finally { setBusy(false); }
  }

  async function submitReport(event: FormEvent<HTMLFormElement>, postId: string) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/social/report", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, reason: reportReason, details: reportDetails }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The report could not be submitted.");
      setReportingPostId(null);
      setReportReason("spam");
      setReportDetails("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The report could not be submitted.");
    } finally {
      setBusy(false);
    }
  }

  async function savePostEdit(postId: string) {
    if (!editBody.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/social", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, body: editBody }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not edit this post.");
      setPosts((current) => current.map((post) => post.id === postId ? { ...post, ...data.post } : post));
      setEditingPostId(null);
      setEditBody("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not edit this post.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="social-feed">
    <form className="social-composer" onSubmit={publish}>
      <label htmlFor="post-body">Share a thought</label>
      <textarea id="post-body" value={body} onChange={(event) => setBody(event.target.value)} maxLength={4000} rows={3} placeholder="What’s happening?" />
      <button type="button" className="text-button poll-toggle" onClick={() => setPollMode((current) => !current)}>{pollMode ? "Remove poll" : "Add poll"}</button>
      {pollMode && (
        <div className="poll-options-editor">
          {pollOptions.map((option, index) => (
            <input
              key={index}
              value={option}
              maxLength={80}
              placeholder={`Option ${index + 1}`}
              onChange={(event) => setPollOptions((current) => current.map((value, optionIndex) => optionIndex === index ? event.target.value : value))}
            />
          ))}
          {pollOptions.length < 6 && <button type="button" className="text-button" onClick={() => setPollOptions((current) => [...current, ""])}>Add option</button>}
        </div>
      )}
      <div>
        <small>{body.length}/4000 · {pollMode ? "Poll post" : "Text only for now"}</small>
        <select aria-label="Post audience" value={audience} onChange={(event) => setAudience(event.target.value as "everyone" | "followers")}>
          <option value="everyone">Everyone</option>
          <option value="followers">Followers</option>
        </select>
        <button className="primary-button" disabled={busy || !body.trim() || (pollMode && pollOptions.map((option) => option.trim()).filter(Boolean).length < 2)}>{busy ? "Publishing…" : "Post"}</button>
      </div>
    </form>
    <div className="feed-tabs"><button type="button" className="feed-tab" aria-current={feed === "for-you" ? "page" : undefined} onClick={() => void changeFeed("for-you")}>For you</button><button type="button" className="feed-tab" aria-current={feed === "following" ? "page" : undefined} onClick={() => void changeFeed("following")}>Following</button></div>
    {error && <p className="chat-error" role="alert">{error}</p>}
    {posts.length === 0 && !loading ? (
      <p className="chat-empty">No posts here yet. Follow someone or share the first thought.</p>
    ) : (
      <div className="social-post-list">
        {posts.map((post) => (
          <article className="social-post" key={post.id}>
            {post.postType === "repost" && <small className="social-repost-label">{post.displayName} reposted</small>}
            <div className="social-post-header">
              <div>
                <strong>{post.postType === "quote" ? post.displayName : post.postType === "repost" ? post.displayName : post.displayName}</strong>
                <small suppressHydrationWarning>@{post.username} · {new Date(post.createdAt).toLocaleDateString()}</small>
              </div>
              {post.followStatus === "none" && <button type="button" className="text-button" disabled={busy} onClick={() => void follow(post.ownerId)}>Follow</button>}
              {post.followStatus === "accepted" && ownUserId !== post.ownerId && <button type="button" className="text-button" disabled={busy} onClick={() => void unfollow(post.ownerId)}>Unfollow</button>}
              {post.followStatus === "pending" && <span className="social-pending">Requested</span>}
              {ownUserId === post.ownerId && (
                <>
                  {post.postType !== "repost" && post.postType !== "reply" && (
                    <button type="button" className="text-button" disabled={busy} onClick={() => { setEditingPostId(post.id); setEditBody(post.body); }}>Edit</button>
                  )}
                  <button type="button" className="text-button" disabled={busy} onClick={() => void removePost(post.id)}>Delete</button>
                </>
              )}
            </div>
            {editingPostId === post.id ? (
              <form className="social-edit-form" onSubmit={(event) => { event.preventDefault(); void savePostEdit(post.id); }}>
                <label className="sr-only" htmlFor={`edit-post-${post.id}`}>Edit post</label>
                <textarea id={`edit-post-${post.id}`} value={editBody} onChange={(event) => setEditBody(event.target.value)} maxLength={4000} rows={3} />
                <div>
                  <button className="text-button" type="submit" disabled={busy || !editBody.trim()}>{busy ? "Saving…" : "Save"}</button>
                  <button className="text-button" type="button" onClick={() => { setEditingPostId(null); setEditBody(""); }} disabled={busy}>Cancel</button>
                </div>
              </form>
            ) : post.postType !== "repost" && <PostText text={post.body} />}
            {post.poll && (
              <div className="social-poll" aria-label="Poll">
                {post.poll.options.map((option) => {
                  const total = post.poll?.options.reduce((sum, item) => sum + item.votes, 0) ?? 0;
                  const percent = total > 0 ? Math.round((option.votes / total) * 100) : 0;
                  const voted = post.poll?.votedOptionIndex === option.index;
                  return (
                    <button
                      type="button"
                      className="poll-option"
                      key={option.index}
                      disabled={busy || post.poll?.votedOptionIndex !== undefined}
                      onClick={() => void votePoll(post.id, post.poll!.id, option.index)}
                      aria-pressed={voted}
                    >
                      <span>{option.text}</span>
                      <small>{percent}% · {option.votes} vote{option.votes === 1 ? "" : "s"}</small>
                    </button>
                  );
                })}
                {post.poll.votedOptionIndex !== undefined && <small className="poll-voted">Your vote is recorded.</small>}
              </div>
            )}
            {post.sourcePost && (
              <article className="quoted-post">
                <strong>{post.sourcePost.displayName}</strong>
                <small>@{post.sourcePost.username}</small>
                <PostText text={post.sourcePost.body} />
              </article>
            )}
            <div className="social-post-actions">
              <button type="button" className="text-button" disabled={busy} onClick={() => void toggleLike(post.id)}>
                {post.likedByMe ? "Liked" : "Like"}{typeof post.likeCount === "number" ? ` (${post.likeCount})` : ""}
              </button>
              {post.postType !== "repost" && (
                <button type="button" className="text-button" disabled={busy} onClick={() => void loadReplies(post.id)}>
                  Replies{replies[post.id]?.length ? ` (${replies[post.id].length})` : ""}
                </button>
              )}
              <button type="button" className="text-button" disabled={busy} onClick={() => void repost(post.postType === "repost" && post.sourcePost ? post.sourcePost.id : post.id)}>Repost</button>
              <button type="button" className="text-button" disabled={busy} onClick={() => setQuotingPostId((current) => current === post.id ? null : post.id)}>Quote</button>
              {post.shareable !== false && (
                <button type="button" className="text-button" disabled={busy} onClick={() => setSharingPostId((current) => current === post.id ? null : post.id)}>Share</button>
              )}
              <button type="button" className="text-button" disabled={busy} onClick={() => void toggleBookmark(post.id)}>{post.bookmarkedByMe ? "Saved" : "Bookmark"}</button>
              {ownUserId !== post.ownerId && (
                <button type="button" className="text-button" disabled={busy} onClick={() => setReportingPostId((current) => current === post.id ? null : post.id)}>Report</button>
              )}
            </div>
            {reportingPostId === post.id && (
              <form className="social-report-form" onSubmit={(event) => void submitReport(event, post.id)}>
                <label htmlFor={`report-reason-${post.id}`}>Reason</label>
                <select id={`report-reason-${post.id}`} value={reportReason} onChange={(event) => setReportReason(event.target.value)}>
                  <option value="spam">Spam</option>
                  <option value="harassment">Harassment</option>
                  <option value="misinformation">Misinformation</option>
                  <option value="nudity">Nudity</option>
                  <option value="violence">Violence</option>
                  <option value="other">Other</option>
                </select>
                <label htmlFor={`report-details-${post.id}`}>Details <span>(optional)</span></label>
                <textarea id={`report-details-${post.id}`} value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} maxLength={500} rows={3} placeholder="Add context for moderators." />
                <div>
                  <button className="text-button" type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit report"}</button>
                  <button className="text-button" type="button" onClick={() => setReportingPostId(null)} disabled={busy}>Cancel</button>
                </div>
              </form>
            )}
            {sharingPostId === post.id && (
              <form className="social-share-form" onSubmit={(event) => void sharePost(event, post.postType === "repost" && post.sourcePost ? post.sourcePost.id : post.id)}>
                <label htmlFor={`share-kind-${post.id}`}>Share to</label>
                <select id={`share-kind-${post.id}`} value={shareKind} onChange={(event) => setShareKind(event.target.value as "chat" | "group")}>
                  <option value="chat">Private chat</option>
                  <option value="group">Group</option>
                </select>
                <label htmlFor={`share-target-${post.id}`} className="sr-only">Destination 10-digit ID</label>
                <input
                  id={`share-target-${post.id}`}
                  inputMode="numeric"
                  maxLength={10}
                  pattern="[0-9]{10}"
                  value={shareTargetId}
                  onChange={(event) => setShareTargetId(event.target.value.replace(/\D/g, ""))}
                  placeholder={shareKind === "chat" ? "Recipient 10-digit ID" : "Group 10-digit ID"}
                />
                <button className="text-button" type="submit" disabled={busy || shareTargetId.length !== 10}>{busy ? "Sharing…" : "Send"}</button>
                <button className="text-button" type="button" onClick={() => setSharingPostId(null)}>Cancel</button>
              </form>
            )}
            {quotingPostId === post.id && (
              <form className="social-reply-form" onSubmit={(event) => void publishQuote(event, post.id)}>
                <label className="sr-only" htmlFor={`quote-${post.id}`}>Quote post</label>
                <input id={`quote-${post.id}`} value={quoteBody} onChange={(event) => setQuoteBody(event.target.value)} maxLength={4000} placeholder="Add your thoughts…" />
                <button className="text-button" type="submit" disabled={busy || !quoteBody.trim()}>{busy ? "Posting…" : "Quote"}</button>
              </form>
            )}
            {replyingPostId === post.id && (
              <div className="social-replies">
                <div className="social-reply-list">
                  {(replies[post.id] ?? []).map((reply) => (
                    <article className="social-reply" key={reply.id}>
                      <strong>{reply.displayName}</strong>
                      <small suppressHydrationWarning>@{reply.username}</small>
                      <PostText text={reply.body} />
                    </article>
                  ))}
                </div>
                <form className="social-reply-form" onSubmit={(event) => void publishReply(event, post.id)}>
                  <label className="sr-only" htmlFor={`reply-${post.id}`}>Reply</label>
                  <input id={`reply-${post.id}`} value={replyBody} onChange={(event) => setReplyBody(event.target.value)} maxLength={4000} placeholder="Write a reply…" />
                  <button className="text-button" type="submit" disabled={busy || !replyBody.trim()}>{busy ? "Posting…" : "Reply"}</button>
                </form>
              </div>
            )}
          </article>
        ))}
      </div>
    )}
    <button type="button" className="text-button social-more" disabled={loading || posts.length === 0} onClick={() => void load(feed, posts.at(-1)?.createdAt)}>{loading ? "Loading…" : "Load more"}</button>
  </div>;
}
