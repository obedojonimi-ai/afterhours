# Application Technical Architecture

This document is the technical blueprint for the application described in `SPEC.md`. Approved product and stack choices are recorded in `DECISION.md`. Follow those documents and do not change an approved decision without explicit permission. Mark unresolved choices as open rather than guessing.

Current implementation includes the Phase 1 foundation, email/password authentication and private profile management, a text and media one-to-one messaging slice, block/unblock management, and Dexie.js IndexedDB caching with an idempotent offline text-message outbox for 1-to-1 conversations. Messaging uses server-side Appwrite TablesDB REST operations. Realtime updates, offline media attachments, and scheduled physical retention cleanup are not implemented. The remaining sections describe target architecture unless explicitly marked implemented.

## 1. Overview

The application combines Telegram-inspired messaging with Threads-inspired social networking:

- Private messaging.
- Group conversations.
- Broadcasting channels.
- Social networking.
- Stories.
- Private chat streaks and shared virtual pets.
- Offline-first PWA functionality.

The first release is a Progressive Web Application. The architecture prioritises security, maintainability, performance, efficient data use, and future expansion.

## 2. Approved Technology Stack

### Frontend

- Next.js App Router.
- React.
- TypeScript.
- Tailwind CSS.

### Backend

- Appwrite Authentication.
- Appwrite Databases.
- Appwrite Storage.
- Appwrite Realtime.
- Appwrite Functions.
- Appwrite Messaging where appropriate.

### Offline and PWA

- IndexedDB managed through Dexie.js.
- Web App Manifest.
- Service Worker and Cache Storage API.
- Web Push API where supported.

### Development

- Git and GitHub.
- Automated testing as features are implemented.
- Environment-based configuration.

Do not replace Appwrite with Supabase or another backend. Check package compatibility and current official documentation before implementing integrations. Keep development, staging, and production configuration separated where practical. Do not commit secrets.

## 3. High-Level System Architecture

```mermaid
flowchart TD
  Users[Users] --> PWA[Next.js PWA frontend]
  PWA --> UI[User interface]
  PWA --> AuthLayer[Authentication and session layer]
  PWA --> DataLayer[Application data layer]
  DataLayer --> Offline[Offline engine]
  Offline --> IndexedDB[(IndexedDB)]
  Offline --> Dexie[Dexie.js]
  PWA --> Server[Trusted Next.js server operations]
  Server --> SDK[Server-side Appwrite SDK]
  SDK --> Auth[Appwrite Authentication]
  SDK --> DB[(Appwrite Databases)]
  SDK --> Storage[(Appwrite Storage)]
  DB --> Realtime[Appwrite Realtime]
  Functions[Appwrite Functions] --> DB
  Functions --> Notifications[Notification processing]
  Notifications --> Push[Web Push]
  Push --> Worker[Service Worker]
```

This diagram shows logical responsibilities. Privileged backend operations and credentials must never be exposed to the browser. Data access and permissions must be validated by trusted server-side code.

## 4. Frontend Architecture

Use Next.js App Router with TypeScript. Organise the frontend into clear, reusable modules. A possible structure is:

```text
app/
  (auth)/
  (main)/
    home/
    chats/
    groups/
    channels/
    profile/
    stories/
    notifications/
  settings/
  search/
  api/
components/
  ui/
  navigation/
  messaging/
  groups/
  channels/
  social/
  stories/
  profile/
  notifications/
  skeletons/
  shared/
features/
  authentication/
  users/
  messaging/
  groups/
  channels/
  social/
  stories/
  streaks/
  notifications/
  privacy/
lib/
  appwrite/
  database/
  offline/
  sync/
  validation/
  utilities/
hooks/
types/
config/
styles/
```

This is a proposed structure, not a requirement to create empty folders for every feature. Adjust it as needed while keeping features, shared components, and backend services clearly separated. Do not put the entire application in one enormous component or service file.

## 5. Authentication Architecture

Use Appwrite Authentication. Maintain a secure mapping between Appwrite's internal authentication identity and the application's 10-digit user ID. The application user document uses the 10-digit ID as its document ID.

Account creation must run through a trusted backend operation:

```text
User registers
  -> Appwrite Authentication
  -> trusted account creation
  -> generate unique 10-digit ID
  -> allocate ID safely under concurrent registration
  -> create application user document
  -> save secure identity mapping
  -> complete registration
```

Preserve leading zeros by treating IDs as strings. Never use client-side randomness for ID generation or expose privileged account-creation credentials in frontend code. Handle allocation collisions and simultaneous registrations safely.

### First implementation slice

The initial implementation uses Appwrite email/password authentication through server-only REST requests. Registration creates an Appwrite Authentication user, then creates an `app_users` TablesDB row with a cryptographically generated 10-digit string as its row ID. The row maps `authUserId` to the application ID. Unique indexes on `authUserId` and canonical lowercase `username` prevent duplicate mappings and usernames. The server retries an application-ID collision and compensates by deleting the newly created auth user if profile creation fails.

| `app_users` field | Type | Rules |
| --- | --- | --- |
| Row ID | String | Exactly 10 numeric characters; application user ID |
| `authUserId` | String | Required; unique Appwrite Authentication ID |
| `username` | String | Required; unique and stored lowercase; provisional 3–24 characters `[a-z0-9_]` |
| `displayName` | String | Required; 1–80 characters |
| `bio` | Text | Optional; initially empty; 160-character validation is provisional |
| `isPrivate` | Boolean | Required; initially `true` so profiles begin private |

The table has row security enabled and no public table or row permissions. Only the trusted server uses the API key. Profile lookups first validate the session with Appwrite Authentication, then query the mapping by the verified internal auth ID. Email verification is not implemented yet. The current authentication limiter is process-local and must be replaced with a shared limiter before public deployment.

Username format and case-handling rules remain provisional until approved in `DECISION.md`.

## Messaging slice currently implemented

The first messaging increment provides a signed-in inbox, exact full-ID recipient lookup, and one-to-one text conversation pages. The server resolves the sender from the validated session, validates the recipient ID and message payload, rejects self-messaging, checks account visibility and bilateral blocks, and performs message reads/writes using the server-only Appwrite API key. Private recipients can only be found by an existing conversation participant; new private-account chat requests are not supported because a request/approval flow has not been designed. Responses are no-store. Only text is supported, with a provisional 4,000-character application/table limit.

The `messages` table uses private table and row security with no client permissions. Fields are `chatId` (sorted pair of application IDs), `senderId`, `recipientId`, `body`, `operationId`, `createdAt`, and `expiresAt`. Each message row receives a server-generated 10-digit row ID; the operation UUID is stored separately and covered by a unique `(chatId, senderId, operationId)` index to make retries idempotent. Query indexes support conversation, sender, and recipient lookups. The `blocks` table is also provisioned privately with blocker, blocked user, timestamp, and unique pair indexes, and users can block from conversations and view/unblock accounts from `/profile` via `/api/blocks`.

The server stamps a 30-day expiry and hides expired messages from reads and the inbox. This does not physically delete expired rows. No server realtime subscription, offline local storage/queue, sent/delivered receipts, pagination beyond an initial maximum of 100 messages, new-chat request flow for private recipients, automated integration tests, or abuse rate limiter is implemented. Run `npm run db:setup` after the Appwrite database exists to provision the additive tables and indexes. Live service setup and message flows remain unverified until Appwrite connectivity is available.

Authenticated profile updates currently allow changing `displayName`, `bio`, and `isPrivate`. The API verifies the Appwrite session, resolves the profile from its verified internal identity, and patches only those allowed fields; client-supplied IDs and permission fields are ignored. The 160-character bio maximum is an implementation limit pending product approval. `username` and the 10-digit row ID are read-only. The public/private preference is stored, but no public profile or discovery endpoint exists yet.

## 6. Database Architecture

Use logically separated collections. Do not put all application data in one collection. These are proposed logical entities, not permission to create every collection without design:

| Area | Proposed entities |
| --- | --- |
| Identity and settings | `users`, `user_settings`, `user_devices`, `user_sessions`, `user_id_allocations` |
| Messaging | `chats`, `chat_members`, `messages`, `message_reactions`, `message_receipts`, `message_media`, `chat_invitations` |
| Groups | `group_invitations`, `group_join_requests`, `group_member_permissions` |
| Channels | `channels`, `channel_members`, `channel_posts` |
| Social | `posts`, `comments`, `likes`, `reposts`, `follows`, `follow_requests`, `bookmarks`, `hashtags`, `polls`, `poll_votes` |
| Stories | `stories`, `story_views`, `story_reactions` |
| Notifications | `notifications`, `notification_preferences`, `push_subscriptions` |
| Streaks and pets | `chat_streaks`, `virtual_pets`, `pet_items`, `pet_milestones` |
| Privacy and moderation | `blocks`, `restrictions`, `reports`, `moderation_actions`, `audit_logs` |
| Operations | `scheduled_tasks`, `pending_account_deletions`, `retention_records` |

Before implementation of a collection:

1. Verify current Appwrite database capabilities and limits.
2. Define document fields and relationships.
3. Define indexes and access permissions.
4. Check document and query limits.
5. Document required transactions or compensating operations.

Avoid unnecessary duplication of user information. Keep private phone details separate from public profile data.

## 7. User Identity Relationships

Application-level relationships reference the application's 10-digit user ID, stored as a string. For example:

```text
USERS:       user_id = "4839201756"
CHATS:       chat_id = "...", created_by = "4839201756"
CHAT_MEMBERS: chat_id = "...", user_id = "4839201756"
MESSAGES:    chat_id = "...", sender_id = "4839201756"
```

Validate each relationship against the authenticated account and its permissions. Never trust a browser-supplied user ID without verifying it against the session.

## 8. Messaging Architecture

Messages live in a dedicated messages collection. The exact schema must be documented before implementation; it may include message ID, chat ID, sender ID, type, text, media reference, reply and forwarding references, server creation time, expiry time, edit time, delivery metadata, and a unique operation ID.

Message flow:

```text
Compose message -> check connectivity
  Online: submit to trusted server -> validate -> persist -> confirm status
  Offline: save as pending locally -> wait for connectivity -> synchronise
On confirmation or failure -> update the visible message state
```

Use unique operation IDs and idempotent server processing to prevent duplicates during retry. Use server timestamps for authoritative timing. Supported states include sending, pending, sent, delivered where supported, read where enabled, and failed. Do not claim delivery before server confirmation.

## 9. Group and Channel Architecture

The first text-only implementation slice provisions private `groups`, `group_members`, `group_messages`, `channels`, `channel_members`, and `channel_posts` TablesDB tables. Group and channel records store owner ID, name, description, and creation time. Membership rows store community ID, user ID, role, and join time. Messages/posts store community ID, sender ID, operation ID, body, creation time, and expiry time. Unique membership indexes prevent duplicate membership; message indexes support community/time ordering and idempotent sender retries. Every table has row security enabled with no client permissions; the trusted server API key performs reads and writes. Membership is checked server-side for reading and posting; channel publishing is owner-only. Group membership creation is owner-only. Creation compensates by deleting the community row if owner membership creation fails. Do not implement group streaks.

The 10-digit text message length and 100-item first page are provisional implementation limits. This slice does not yet support public discovery, subscriber joins, invitations, approvals, removal, administrator promotion, configurable permissions, or physical retention cleanup. The schema and low-level row/index operations have been verified against the configured Appwrite instance; authenticated browser-to-server end-to-end behavior has not.

## 10. Social Architecture

Keep posts, comments, likes, reposts, follows, and bookmarks as separate logical entities. Paginate feeds. The Following feed retrieves eligible content from accounts the user follows. The For You feed can begin with modular ranking based on factors such as recency, interests, follow relationships, engagement, and relevance. Do not download every post. Private account content and restricted posts must never appear to unauthorised users.

## 11. Stories Architecture

Story records should include owner ID, media reference, audience configuration, creation time, and expiry time. Stories expire after 24 hours. The backend enforces audience visibility. A repeatable cleanup process removes expired story records and associated media.

## 12. Streak and Pet Architecture

Calculate streaks using trusted server-side logic and a consistently agreed time zone and calendar-day definition. Do not rely on the device clock. Each eligible private conversation has its own streak and shared pet records. Prevent duplicate daily increments, invalid activity from counting, and users changing their own streak or pet progress. Pet milestones derive from verified streak state. No group streak records or calculations are implemented.

The time zone and qualifying-message rules remain subject to the open decisions in `DECISION.md`.

## 13. Offline Architecture

Offline support is a core requirement. Use Dexie.js to manage IndexedDB. Store appropriate downloaded messages, chat summaries, posts, cached profile information, drafts, pending outgoing messages, media references, preferences, and sync metadata.

Use the service worker to cache the app shell, essential static assets, and appropriate resources. Candidate strategies:

| Resource | Strategy |
| --- | --- |
| App shell | Cache-first |
| Versioned static assets | Cache-first |
| Suitable frequently changing content | Stale-while-revalidate where appropriate |
| User-specific API responses | Permission-aware storage; never shared public caching for private data |
| Media | Cache only when requested or downloaded according to user settings |

Explain that undownloaded content is unavailable offline, browser storage may be cleared or evicted, expired server messages may not be restored, and notifications cannot arrive while disconnected. Request persistent storage where supported, without promising that data can never be removed.

## 14. Synchronisation Architecture

Build a dedicated sync service that:

- Detects connectivity changes and pending local operations.
- Validates the session before processing queued work.
- Sends queued messages and uploads pending media.
- Retries temporary failures with bounded backoff, but does not repeatedly retry permanent failures.
- Avoids duplicate operations through unique IDs and idempotent processing.
- Updates local records after server confirmation and retrieves missed updates.
- Respects retention, expired sessions, removed memberships, and deleted accounts.
- Shows understandable statuses and recoverable errors.

Sync flow:

```text
Connection returns -> find pending operations -> validate session
  -> process messages -> upload media -> fetch server updates
  -> update local database -> display current statuses
```

## 15. File and Media Architecture

Store media in Appwrite Storage and references and metadata in the database. Implement compression, thumbnails, upload/download progress, cancellation where possible, retry handling, file-type and size validation, and secure access checks. Avoid automatically downloading all media. Access must follow the permissions of the associated message, post, story, or channel. Specific file and storage limits remain open.

## 16. Notification Architecture

Use Appwrite Messaging where appropriate. Investigate a Web Push integration supported by target browsers and installed PWAs. Support subscription creation, updates and revocation, notification preferences, background delivery where supported, and deep links. Do not assume Appwrite messaging alone provides every browser PWA capability. Verify current provider configuration and browser requirements before implementation. Provider and device support targets remain open.

## 17. Security Architecture

Validate sensitive operations in trusted backend code, including account creation and ID allocation, permission changes, message and account deletion, moderation, streak calculations, pet milestone updates, and retention cleanup.

Use least-privilege Appwrite permissions. Validate authentication, ownership, membership, role permissions, input data, file access, and rate limits. Never place privileged API keys in frontend bundles. Hiding a button is not a security control.

Consider transport security and storage protection separately from end-to-end encryption. E2EE requires an explicit cryptographic design for key generation, storage, device management, key exchange, recovery, and multi-device support. Do not claim E2EE until implemented and tested. Do not promise absolute screenshot prevention.

## 18. Data Retention Architecture

Private, group, and channel messages expire from the server after 30 days. Use authoritative server-side expiry timestamps. Scheduled cleanup should cover expired messages, associated media, expired stories, and eligible account deletion records. Align backup retention with intended deletion rules. Previously downloaded local copies are not automatically removed when server copies expire and remain subject to device storage and browser behavior.

Track account inactivity using meaningful activity. Account deletion must clean up associated data and relationships before an ID can be reassigned. The approved recovery period and ID cooling-off period remain unresolved.

## 19. Performance Architecture

- Use cursor-based pagination where supported, indexes, and small initial data batches.
- Lazy-load media and use thumbnails.
- Use only relevant Realtime subscriptions and clean them up when no longer needed.
- Cache appropriate data and render progressively.
- Use background synchronisation where supported.
- Load the active screen's data first; do not subscribe globally to every chat or social event.

## 20. Skeleton Loading Architecture

Create reusable screen-matched skeletons, such as chat, message, post, profile, story, notification, and search skeletons. Use subtle animation, support light and dark themes, respect reduced-motion settings, prevent layout shifts, and remove skeletons when data is ready. Prefer usable cached content over a skeleton.

## 21. Testing Architecture

Test the actual behavior before marking a feature complete. Build coverage appropriate to each feature:

- **Unit:** validation, ID allocation, streak and retention calculations, message states, and sync logic.
- **Integration:** authentication, user document creation, Appwrite permissions, messaging, group membership, channel permissions, social actions, media access, and account deletion.
- **End-to-end:** registration, user search, messages, groups, posts, follows, PWA install/open, offline access, reconnect, and message sync.
- **Security:** unauthorised access, privilege escalation, cross-user data access, invalid IDs, expired sessions, and private content exposure.

## 22. Deployment Architecture

Keep environments separate where practical and configure them with environment variables. Provide `.env.example`, setup and database instructions, function deployment instructions, PWA configuration, build, and deployment guidance. Do not commit secrets. Do not choose a permanent hosting solution without documenting its cost, limits, and compatibility. Hosting and Appwrite capacity choices remain open in `DECISION.md`.

## 23. Architectural Rules

1. Separate frontend, backend, and synchronisation responsibilities.
2. Avoid giant components and service files.
3. Use reusable components and consistent TypeScript types.
4. Validate sensitive operations server-side.
5. Never trust client-provided permissions.
6. Centralise Appwrite configuration and keep privileged settings server-only.
7. Keep offline logic separate from presentation logic.
8. Document schemas, indexes, and important architecture changes.
9. Verify current official Appwrite documentation before using its APIs.
10. Do not implement infrastructure beyond the current project phase.

## 24. Phased Implementation

Suggested sequence:

1. Project foundation, environment handling, Appwrite connectivity, and security boundaries.
2. Authentication, identity mapping, profiles, and account privacy.
3. Direct messaging and media, then groups and channels.
4. Social feed, follows, search, and stories.
5. Offline queueing, synchronisation, and PWA installation behavior.
6. Notifications, streaks, shared pets, moderation, and lifecycle cleanup.

Confirm dependencies and relevant open decisions before each phase. Do not build every planned feature or collection at once.

## 25. Open Architecture Choices

Do not silently resolve these choices:

- Hosting and deployment provider.
- Appwrite project/environment layout, capacity, and service boundaries.
- Final database schema, indexes, and exact permission model.
- Authentication providers enabled for launch.
- Push provider and supported browser/device matrix.
- Media size and storage limits.
- Backup, recovery, and expired-data cleanup policy.
- Offline cache limits and device storage policy.
- End-to-end encryption scope and key management.
- Account deletion recovery and ID reassignment cooling-off periods.
- Streak time zone and qualifying-message details.

Record approved resolutions in `DECISION.md` and update `SPEC.md` when a product requirement changes. This architecture is the starting technical blueprint; changes affecting approved product decisions require explicit approval.
