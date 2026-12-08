# Project Changelog

This file records important project changes, completed features, architectural updates, and approved decisions. Record changes clearly so the project can be tracked throughout development. Planned features are not complete features.

## [Unreleased]

### Social post audience controls — 2026-12-09

#### Added

- Added `everyone` and `followers` audience support to social posts (`createSocialPost`, `POST /api/social`, and `SocialFeed` composer).
- Enforced `canViewSocialPost` across `listSocialPosts`, `listSocialReplies`, `togglePostLike`, `toggleSocialBookmark`, `reportSocialPost`, `getSocialPoll`, `voteOnSocialPoll`, and `shareSocialPost`.
- Added `shareable` flag to `SocialPost` and hid the `Share` action in the feed for non-shareable posts.
- Upgraded `next` and `eslint-config-next` to `16.5.0` and enabled `experimental.agentUpgrade: "security"` in `next.config.ts`.

### Social content reporting — 2026-12-02

#### Added

- Added private `social_reports` records with reason, details, status, and reporter ownership.
- Added duplicate-report prevention and server-side post/report validation.
- Added a Report control and reason/details form to social posts.

### Social polls — 2026-12-02

#### Added

- Added private poll, poll-option, and poll-vote tables.
- Added 2–6 option poll creation and server-side vote recording.
- Added one-vote-per-user enforcement and live vote counts.
- Added poll composer controls and poll rendering to the social feed.

### Social post editing — 2026-12-02

#### Added

- Added owner-only editing for regular posts and quote posts.
- Added inline Edit, Save, and Cancel controls to the social feed.
- Reposts and replies remain immutable through the edit endpoint.
- Added server-side `PATCH /api/social` validation for owner and 1–4,000-character text rules.

### Social bookmarks and profile history — 2026-12-02

#### Added

- Added a private `social_bookmarks` table with unique user/post bookmarks.
- Added bookmark toggling and bookmark listing APIs.
- Added profile post-history APIs for the authenticated owner's posts.
- Added My Posts and Saved tabs to the profile page.

### Social hashtags and mentions — 2026-12-02

#### Added

- Added clickable hashtags and mentions in social posts, quoted posts, replies, and search results.
- Extended server-side search to resolve `#topic` and `@username` queries.
- Preserved existing private-account, block, and follow filtering for search results.

### Social post sharing — 2026-12-02

#### Added

- Added authenticated direct sharing of visible posts into private chats and groups.
- Added server-side source-post privacy, blocking, follow, chat, and group membership validation.
- Added feed controls for choosing a chat or group destination and entering its 10-digit ID.

### Social reposts and quote posts — 2026-12-02

#### Added

- Added `repost` and `quote` social post types with parent/source post metadata.
- Added idempotent repost creation and quote-post creation.
- Added source-post hydration, privacy checks, feed rendering, and repost/quote controls.
- Updated the Dexie social cache for repost and quote metadata.

#### Verification

- Appwrite social schema setup passed.
- Live API smoke test passed for repost creation, repeat repost idempotency, quote creation, and feed visibility.
- `npm run lint`, `npx --no-install tsc --noEmit`, and `npm run build` passed.

### Threaded social replies — 2026-12-02

#### Added

- Added `parentPostId` and `postType` fields to social posts.
- Added server-side reply creation and reply listing with private-account, block, and follow checks.
- Added reply controls and inline reply threads to the social feed.
- Updated the Dexie social cache to preserve post/reply metadata.

### 24-hour stories — 2026-12-02

#### Added

- Added private `stories` Appwrite table with 24-hour expiry and audience metadata.
- Added story upload, listing, deletion, and media streaming APIs.
- Added `everyone` and `followers` story audiences with server-side private-account and follow enforcement.
- Added the stories strip to the home feed with photo/video support and owner deletion.

### Community member visibility — 2026-12-02

#### Added

- Added server-side member listing for authenticated group and channel members.
- Added member panels to group and channel rooms with display name, username, and role.
- Limited owner controls to the community owner and channel publishing controls to owners and administrators.
- Increased community membership role column size from 5 to 6 characters to support `member`.

### Lucide icon system — 2026-12-02

#### Added

- Added `lucide-react` and replaced the custom navigation and shell SVG icon system with Lucide components.
- Preserved existing icon names and navigation classes for a focused, behavior-neutral icon migration.

### Authenticated direct-message verification — 2026-12-01

#### Added

- Verified text send, edit, deletion, cross-account receive, media upload/download, and media deletion with disposable accounts.
- Verified offline text queueing, reconnection synchronization, server-confirmed send state, and idempotent outbox behavior.
- Added request-time rendering boundaries for authenticated workspace routes and explicit media 400 responses for invalid file content.

#### Verification

- `npm run lint` passed.
- `npx --no-install tsc --noEmit` passed after Next.js regenerated route types.
- `npm run db:setup` passed.
- Production build compilation and TypeScript checks passed, but the build process stopped at Next.js's security-version guard recommending an upgrade.

### Direct-message media attachments — 2026-12-01

#### Added

- Added private media metadata columns and a media lookup index to the direct-message schema.
- Added authenticated direct-message attachment upload and private streaming authorization.
- Added attachment selection, send, cached display, and delete cleanup to the conversation UI.
- Preserved text-only offline queue behavior; media attachments require connectivity and are not queued in the current slice.

#### Security

- Media views are available only to a participant of the direct conversation that references the media.
- Message deletion removes the sender-owned media file and the message row.
- The existing 10 MB provisional file limit and existing MIME allowlist remain unchanged.

#### Verification

- `npm run lint`, `npx --no-install tsc --noEmit`, and `npm run build` passed.
- `npm run db:setup` provisioned the additive media columns/index successfully in the configured Appwrite database.
- Authenticated browser-to-server media upload remains outstanding.

### Screen design mockups — 2026-11-30

#### Added

- Added a `mockups/` folder with twelve static HTML screens (login, register, home feed light/dark, chats, conversation, groups, group detail, channels, search, profile, desktop home) built from the tokens in `app/globals.css`.
- Captured full-page PNGs in `mockups/screens/` and added a visual gallery at `mockups/index.html`.
- Concept visuals only; no application behaviour, schema, or API changed.

### Appwrite Storage media wiring — 2026-11-29

#### Added

- Provisioned private `media` Appwrite Storage bucket (`fileSecurity: true`, empty public permissions, 10 MB provisional limit, allowed media extensions) in `scripts/setup-appwrite.mjs`.
- Added `uploadMediaFile` and `getMediaFileResponse` helpers in `lib/appwrite/server.ts`.
- Created authenticated `POST /api/media` upload route and `GET /api/media/[fileId]` streaming proxy route with `nosniff` and `private` caching.

### Hydrate social like counts — 2026-11-29

#### Added

- Hydrated `likeCount` and `likedByMe` in `listSocialPosts` (`lib/appwrite/server.ts`) with a graceful fallback if `social_likes` is not yet provisioned.

### Social post likes — 2026-11-29

#### Added

- Additive `social_likes` private table in `scripts/setup-appwrite.mjs` with unique `(postId, userId)` index.
- Server-side `togglePostLike` helper in `lib/appwrite/server.ts` and `POST /api/social/like/[postId]` route.
- Like button with count in `SocialFeed` (`components/social-feed.tsx`).

### Load older messages UI — 2026-11-29

#### Added

- `Load older messages` button in `Conversation` (`components/conversation.tsx`) using cursor pagination (`before`, `limit=50`) and merging results into the Dexie cache.

### Direct message pagination — 2026-11-29

#### Added

- Cursor pagination support (`before`, `limit`) in `listChatMessages` (`lib/appwrite/server.ts`).
- Query parameter support (`before`, `limit`) in `GET /api/chats/[userId]`.

### Draft clearing and conversation stats — 2026-11-29

#### Added

- Cleared draft on successful message send or outbox queueing in `components/conversation.tsx`.
- Server helper `getConversationStats` in `lib/appwrite/server.ts` to report conversation message count and latest activity.

### Offline message drafts — 2026-11-29

#### Added

- Added `drafts` table (v5) in `lib/offline/db.ts` with `getDraft` and `saveDraft`, cleared on sign-out.
- Wired automatic draft persistence and restoration into `Conversation` (`components/conversation.tsx`).

### Community message and post deletion UI — 2026-11-28

#### Added

- `Delete` button on own messages and posts in `CommunityRoom` (`components/community-hub.tsx`).

### Community message and post deletion — 2026-11-28

#### Added

- Server-side `deleteCommunityMessage` helper in `lib/appwrite/server.ts` enforcing sender ownership and community membership.
- Support for `{ messageId }` in `DELETE /api/communities/[kind]/[communityId]`.

### Community skeleton loading — 2026-11-28

#### Added

- Integrated `ChatListSkeleton` into `CommunityHub` and `MessageListSkeleton` into `CommunityRoom` (`components/community-hub.tsx`).

### Reusable skeleton loading — 2026-11-28

#### Added

- Created `components/skeletons.tsx` with `ChatListSkeleton` and `MessageListSkeleton`.
- Integrated skeletons into `ChatInbox` (`components/chat-inbox.tsx`) and `Conversation` (`components/conversation.tsx`) when no cached content is present.

### Clear offline cache on sign-out — 2026-11-28

#### Added

- Added `clearOfflineCache()` in `lib/offline/db.ts` and invoked it during sign-out in `components/app-shell.tsx` to protect private cached data on shared devices.

### Offline communities caching — 2026-11-28

#### Added

- Added `communities` table (v4) in `lib/offline/db.ts` with `getCachedCommunities` and `saveCachedCommunities`.
- Updated `CommunityHub` (`components/community-hub.tsx`) to cache groups and channels in IndexedDB and fall back to cached data when offline.

### Offline social feed caching — 2026-11-28

#### Added

- Added `socialPosts` table (v3) in `lib/offline/db.ts` with `getCachedSocialFeed` and `saveCachedSocialFeed`.
- Updated `components/social-feed.tsx` to cache `For You` and `Following` feeds in IndexedDB and fall back to cached posts when offline.

### Offline chat inbox caching — 2026-11-28

#### Added

- Added `inbox` table (v2) in `lib/offline/db.ts` with `getCachedInbox` and `saveCachedInbox`.
- Updated `components/chat-inbox.tsx` to display cached conversations immediately and work offline.

### Community member removal UI — 2026-11-28

#### Added

- `Remove` button in `CommunityRoom` (`components/community-hub.tsx`) wired to `DELETE /api/communities/[kind]/[communityId]`.

### Live community room polling — 2026-11-28

#### Added

- Visibility-aware 4s background polling in `CommunityRoom` (`components/community-hub.tsx`) so group messages and channel posts update automatically while the tab is visible.

### Share 10-digit ID and invite link — 2026-11-28

#### Added

- `ShareProfileActions` component (`components/share-profile-actions.tsx`) on `/profile` with **Copy 10-digit ID** and **Share invite link** (Web Share API with clipboard fallback).

### Unfollow accounts — 2026-11-28

#### Added

- Server-side `unfollowUser` helper in `lib/appwrite/server.ts`.
- `DELETE /api/social/follow/[userId]` endpoint with same-origin checks and session validation.
- `Unfollow` button on followed accounts in `components/social-feed.tsx`.

### Community member removal — 2026-11-28

#### Added

- Server-side `removeCommunityMember` helper in `lib/appwrite/server.ts` allowing group/channel owners to remove non-owner members.
- `DELETE /api/communities/[kind]/[communityId]` endpoint with same-origin checks, session validation, and 10-digit ID validation.

### Follow requests management — 2026-11-28

#### Added

- Server-side `listFollowRequests` and `respondFollowRequest` helpers in `lib/appwrite/server.ts`.
- `GET` and `POST` handlers on `/api/social/requests` for listing, accepting, and declining pending follow requests.
- `FollowRequests` component (`components/follow-requests.tsx`) on `/profile`.

### Search for accounts and posts — 2026-11-28

#### Added

- Server-side `searchPlatform` helper in `lib/appwrite/server.ts` supporting exact 10-digit ID lookup, public account search (excluding blocked accounts), and social post filtering.
- `GET /api/search` endpoint with session validation and `no-store` responses.
- `SearchView` component (`components/search-view.tsx`) for searching accounts and posts.

### Social post deletion — 2026-11-28

#### Added

- Server-side `deleteSocialPost` helper in `lib/appwrite/server.ts` enforcing post ownership.
- `DELETE /api/social` endpoint with same-origin checks and session validation.
- `Delete` button on own posts in `components/social-feed.tsx`.

### Message editing and deletion — 2026-11-28

#### Added

- Server-side `editChatMessage` and `deleteChatMessage` helpers in `lib/appwrite/server.ts` enforcing sender ownership and conversation membership.
- `PATCH` and `DELETE` handlers on `/api/chats/[userId]` with same-origin checks, session validation, and 1–4,000 character body validation.
- Inline `Edit` and `Delete` actions for own messages in `components/conversation.tsx`, synced with the Dexie cache.

### Live conversation polling — 2026-11-28

#### Added

- Added visibility-aware background polling (every 4s while tab is visible and online) in `components/conversation.tsx` to sync incoming messages and update the Dexie cache without manual refresh.

### Offline messaging cache and outbox — 2026-11-28

#### Added

- Installed `dexie` and created `lib/offline/db.ts` for IndexedDB caching of conversations (`messages`, `recipients`) and an idempotent offline `outbox` queue.
- Updated `components/conversation.tsx` to load cached messages immediately, queue outgoing messages offline with `Pending offline sync` status, auto-sync on reconnection, and support manual retry for failed outbox items.

### Block and unblock management — 2026-11-28

#### Added

- Server-side `listBlockedUsers`, `blockUser`, and `unblockUser` helpers in `lib/appwrite/server.ts`.
- Authenticated `/api/blocks` (`GET`, `POST`, `DELETE`) route with same-origin checks, 10-digit ID validation, and `no-store` responses.
- `Block` action in private conversations (`components/conversation.tsx`) and a `Blocked accounts` list with `Unblock` actions on `/profile` (`components/blocked-users.tsx`).

### Groups and channels foundation — 2026-11-27

#### Added

- Text-only group and channel create/list screens with protected conversations and posts.
- Server-side membership checks, owner-only member addition, and owner-only channel publishing.
- Additive private Appwrite schemas for groups, memberships, group messages, channels, channel memberships, and channel posts.
- Unique member and operation indexes, plus 30-day expiry timestamps for group messages and channel posts.

#### Security

- Kept all community tables private with no client row permissions; server routes resolve identity from the session.
- Validated same-origin mutations, community kind, 10-digit account IDs, message fields, and owner/membership permissions.

#### Limitations

- Appwrite schema setup could not be completed this turn because configured-host DNS lookups returned `EAI_AGAIN` twice.
- Public discovery, join requests, invitations, member removal, role changes, subscriber joins, media, moderation, and physical retention cleanup remain unimplemented.
- Group-size cap remains unresolved; the interface does not enforce a made-up maximum.

#### Verification

- Live Appwrite readback confirmed the six group/channel tables have the expected columns, indexes, row security, and no public table permissions.
- Temporary live row checks passed for group/channel creation, membership, message/post writes, unique membership and operation constraints; all temporary rows were removed.
- Verification caught and fixed the community POST handler rejecting the `operationId` field sent by the UI.
- `npm run lint`, `npx --no-install tsc --noEmit`, `npm run build`, and `git diff --check` passed after the fix.
- Authenticated end-to-end browser tests remain outstanding.

### Direct messaging slice — 2026-11-26

#### Added

- Signed-in chat inbox with exact 10-digit ID recipient lookup and recent conversations.
- Text-only one-to-one conversation screen with server-confirmed message state and manual refresh.
- Server-side message reads and writes with session identity resolution, same-origin send validation, bilateral block checks, private-account restrictions, retry idempotency, and 30-day expiry timestamps.
- Additive setup for private `messages` and `blocks` TablesDB tables with indexes.

#### Security

- Kept message and block tables private with no client row permissions; all access uses trusted server routes.
- Validated message body, size, operation ID, 10-digit recipient ID, and relationship against the authenticated profile.

#### Limitations

- The 4,000-character message limit is provisional pending approval.
- Private recipients cannot receive a first message until a chat request/approval flow is designed.
- Expiry is enforced when reading; scheduled physical deletion is not implemented.
- Blocking can be enforced when a block exists, but block management UI is not implemented.
- Offline queueing, Appwrite Realtime, delivery/read receipts, message pagination, media, and automated messaging tests are not implemented.
- Authenticated browser-to-server conversation flow has not been exercised end to end because local server probing was blocked by the environment.
- Appwrite message queries currently return a bounded recent set; cursor pagination is not implemented.

#### Verification

- `npm run db:setup` passed and was rerun successfully, confirming additive schema setup is repeatable against the configured database. Live Appwrite row checks passed for profile rows, message insertion, duplicate operation rejection, and private block rows; temporary test rows were removed.
- `npm run lint`, `npx --no-install tsc --noEmit`, `npm run build`, setup-script syntax checks, and `git diff --check` passed. A first parallel type-check overlapped Next's build output regeneration and failed due to missing generated route types; the sequential rerun passed.
- The configured Appwrite database `afterhours` was created because the project initially had no database. The local `npm run db:setup` needs network access; the first sandboxed attempt failed DNS resolution, and the network-enabled rerun passed.
- The Next.js agent feedback command was attempted with and without network access and could not check whether feedback is enabled.

### Profiles and account privacy — 2026-11-26

#### Added

- Authenticated editing for display name, bio, and private-account preference.
- Profile identity and read-only account ID/username display.
- Server-side profile update validation and no-store responses.

#### Security

- Profile updates resolve the user's application row from the verified Appwrite session; client-provided identity and permission fields are not accepted.
- Private-account preference remains enabled by default.

#### Limitations

- The 160-character bio limit and username rules are provisional pending product decisions.
- Public profile serving and discovery are not implemented; changing the visibility preference only saves the setting.
- Appwrite profile updates could not be live-tested because the configured endpoint could not be resolved in the environment.

#### Verification

- `npm run lint` and `npx --no-install tsc --noEmit` passed.
- `npm run build` passed after the first attempt failed with a Windows `EPERM` while creating a generated route-types folder; creating that missing folder under `.next` allowed the retry to complete.

### Authentication and identity foundation — 2026-11-26

#### Added

- Email/password registration and sign-in through server-side Appwrite REST requests.
- Server-generated unique 10-digit application IDs stored as strings and used as profile row IDs.
- Private Appwrite session cookies, protected workspace routes, profile identity display, and sign-out.
- Additive `app_users` TablesDB setup script with unique indexes for username and auth identity.
- Same-origin checks and a process-local authentication attempt limiter.
- New profiles start private by default.

#### Security

- Kept the Appwrite API key on the server and restricted profile table permissions to the server API key.
- Validated the Appwrite session before looking up the application profile mapping.

#### Limitations

- Appwrite connectivity and real account flows could not be live-tested in this environment.
- Run `npm run db:setup` against the configured Appwrite project before using registration; the database must already exist.
- Email verification is not implemented. Username rules remain provisional pending approval.
- The auth limiter is process-local and must be replaced by a shared rate limiter before public deployment.
- No automated auth test runner is configured; lint, TypeScript, and production build checks are used for this slice.

### Foundation implementation — 2026-11-26

#### Added

- Responsive application navigation for Home, Chats, Groups, Channels, and Profile, with Search and Notifications routes.
- Persistent light, dark, and system theme selection.
- Route-level loading, error, not-found, empty, and offline states.
- Initial web manifest, service worker, app icon, and static offline fallback. Private routes and API responses are not cached.

#### Changed

- Replaced the legacy Afterhours setup README with current project status and development guidance.

#### Limitations

- Authentication, Appwrite, Dexie/IndexedDB data storage, messaging, social features, and background push delivery are not implemented.
- PWA installation and device-specific offline behavior have not yet been validated on supported browsers and devices.
- Legacy Appwrite setup scripts remain in `package.json` but reference source files that are currently absent.
- No automated test runner is configured yet; the foundation was checked with lint, TypeScript, and a production build.

#### Verification

- `npm run lint` — passed.
- `npx --no-install tsc --noEmit` — passed.
- `npm run build` — passed.
- `npm run dev` — started and reported ready; an HTTP probe from the shell was blocked by local socket permissions.

### Added

- Initial product specification in `SPEC.md`.
- Initial technical architecture in `ARCHITECTURE.md`.
- Permanent development instructions for Codex in `AGENTS.md`.
- Project decision records in `DECISION.md`.
- Planning for an installable Progressive Web App (PWA).
- Planning for offline access and background synchronisation.
- Planning for private messaging, groups, channels, and social networking.
- Planning for private chat streaks and shared virtual pets.
- Planning for privacy, security, and account management.
- This changelog and its update rules.

### Changed

- Reset the application entry points to a minimal Next.js root layout, welcome home page, and Tailwind CSS global stylesheet.

### Removed

- Previous messaging application UI, API routes, Appwrite helper and setup scripts, PWA registration and service worker, manifest, and product-specific public assets.

### Confirmed Decisions

- Next.js and TypeScript for the frontend.
- Appwrite for authentication, database, storage, realtime features, and backend services.
- Tailwind CSS for styling.
- IndexedDB with Dexie.js for local offline storage.
- Service Worker for PWA functionality.
- GitHub for source control.
- PWA is the first platform; separate native mobile applications are not part of the initial release.
- Each user receives a randomly generated, unique 10-digit numeric ID, stored as a string to preserve leading zeros.
- Appwrite's internal authentication identity remains separate from the public 10-digit user ID.
- Phone numbers are private by default.
- Users can share the platform invitation link through supported apps or copy it.
- QR-code profile sharing is excluded.
- Private chat streaks are supported; group streaks are excluded.
- Voice and video calling and bots are excluded from the initial release.
- Messages and associated message media are intended to be deleted from the server after 30 days.
- Stories expire after 24 hours.
- Accounts inactive for one year are subject to the account deletion process.
- Previously downloaded content should remain accessible offline while it remains stored on the user's device.
- Offline messages are queued locally and synchronised when connectivity returns.
- Privacy and security rules must be enforced by the backend, not only by the interface.

### Pending Decisions

These items require confirmation or technical validation before the relevant features are finalised:

- Maximum group membership.
- Maximum file upload size.
- Message editing time limit.
- Whether pinned messages follow the normal 30-day retention period.
- Whether users can disable discovery through their 10-digit ID.
- Account deletion recovery period.
- Cooling-off period before a deleted user's ID can be reassigned.
- Hosting provider.
- Appwrite deployment capacity and scaling limits.
- Reliable closed-browser PWA push notification configuration.
- End-to-end encryption design and implementation scope.
- Backup and expired-media cleanup policies.
- Final offline synchronisation conflict rules.

### Development History — Initial Planning

- No new platform application features have been implemented yet; this repository currently contains a minimal Next.js starting page.
- Project requirements and technical decisions are being documented before feature implementation.
- Development will proceed in controlled phases.
- Each completed phase must be tested and documented before moving forward.

## Changelog Rules

For every meaningful project update:

1. Add the date of the change.
2. Record new features under **Added**.
3. Record modifications under **Changed**.
4. Record bug fixes under **Fixed**.
5. Record removed features under **Removed**.
6. Record security-related changes under **Security**.
7. Record important technical decisions under **Decisions**.
8. Do not mark a feature complete unless it has been implemented and tested.
9. Keep pending decisions separate from confirmed decisions.
10. Preserve previous changelog entries instead of replacing them.

Use this format for future updates:

```text
[Version or Development Phase] - YYYY-MM-DD

Added
- Description of the completed feature.

Changed
- Description of the modification.

Fixed
- Description of the bug fix.

Removed
- Description of the removed feature.

Security
- Description of the security improvement.

Decisions
- Description of the approved technical or product decision.
```
