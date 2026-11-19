# afterhours

A dark, mobile-first anonymous messaging MVP built with Next.js App Router, TypeScript, Tailwind CSS 4, and Appwrite Cloud TablesDB.

## Implementation plan

1. Establish Appwrite email/password accounts with username/password sign-in, keep account recovery email-based, and exchange a verified Appwrite JWT for a short-lived HTTP-only app cookie.
2. Store profiles, friendships, invitations, conversations, memberships, messages, read states, blocks, and reports in private Appwrite tables.
3. Route all database access through server handlers. Authenticate every request and enforce friend or active-group membership before reading or writing a conversation.
4. Build responsive Chats, Friends, Groups, Invitations, and Profile screens with search, empty states, errors, and confirmation for leaving groups.
5. Provision required tables, columns, and indexes using the setup script, then verify with lint and production build.

## Configure Appwrite

1. Copy `.env.example` to `.env.local` and fill in the endpoint, project ID, and server API key. Keep `.env.local` private; it is ignored by Git. The API key must never use a `NEXT_PUBLIC_` name.
2. Use `APPWRITE_DATABASE_ID=afterhours` or choose another ID consistently.
3. In Appwrite Console, add your local and production application origins to **Auth → Security → Platforms → Web**. Enable Email/Password in **Auth → Settings → Auth methods**. Google sign-in is not used.
4. Run `npm run db:setup` to create a serverless TablesDB database, private tables, columns, indexes, and the private profile-media bucket. It leaves dedicated capacity unset to use the free shared database tier. The API key needs database/table read/write and Storage file read/write/delete permissions.
5. Run `npm run dev` and open `http://localhost:3000`.

For an existing deployment, rerun `npm run db:setup` after pulling updates that add profile fields or storage resources. The setup script adds missing resources without replacing existing profile data.

The Next.js scripts start Node with its system CA store enabled so the server can validate Appwrite HTTPS certificates in environments that install trusted local certificate authorities.

`NEXT_PUBLIC_APPWRITE_ENDPOINT` and `NEXT_PUBLIC_APPWRITE_PROJECT_ID` are public identifiers. `APPWRITE_API_KEY` is server-only. The server uses the key to access tables whose client permissions are empty; the server route performs the user and membership checks before each operation. Do not expose the API key or give client apps direct database access.

## Data model

| Table | Purpose | Important indexes |
| --- | --- | --- |
| `profiles` | UID-to-username profile and private appearance preferences | unique `username` |
| `friendships` | Pending and accepted friend edges | `from`, `to` |
| `invitations` | Explicit group invitations and responses | `to`, `conversationId` |
| `conversations` | Private and group conversation metadata | server filters by participant or membership |
| `memberships` | Group membership history; `leftAt` revokes access | `conversationId`, `userId` |
| `messages` | Message body, moderation sender ID, timestamp | `conversationId`, `senderId` |
| `read_states` | Per-user read timestamp for unread counts | `userId`, `conversationId` |
| `blocks` | Block relationships checked before friend requests | `from`, `to` |
| `reports` | Private moderation submissions | See Appwrite console for moderation access |

Tables have no client permissions and row security is enabled. Message ownership stays server-side for moderation. Private friend chats show usernames; group messages remain anonymous. Group membership is checked on every message read and send; leaving sets `leftAt` and prevents subsequent access. A new invitation is required to join again.

## Current MVP scope

- Working email/password signup, username/password sign-in through a server-side username lookup, email password recovery, and profile setup during registration. The login lookup never returns a user's email to the browser.
- Username/UID search, friend request send/accept/decline, private chats for accepted friends, group creation, invitation accept/decline, and leaving a group.
- Text messages, timestamps, anonymous presentation, polling updates, unread counts, server-side membership checks, block/report endpoints, and basic server-side message/invitation throttles.
- Profile photos, custom chat wallpapers, synced light/dark mode, and selectable accent colors. Images are resized in the browser and uploaded to a private Appwrite Storage bucket; the app serves them only to the signed-in account. A wallpaper's sampled color becomes the app accent. Run `npm run db:setup` to add the appearance columns and private media bucket to an existing project.
- Account recovery email delivery depends on Appwrite email templates and configured redirect origins.

Moderation tooling and transactional rate limiting are not included yet. Messages update by short polling; Appwrite Realtime can replace polling when a per-user permission model is introduced.

The username login route looks up a profile and account email using the server API key, submits the supplied password to Appwrite's standard email/password session endpoint, then stores only a verified short-lived JWT in the app's HTTP-only cookie. The API key must have `users.read`, `users.write`, database/table read/write, and Storage file read/write/delete scopes for this flow, secure session renewal, and private media handling.

## Security notes

- The API key pasted during setup should be rotated in Appwrite after it has been placed in a local environment, since it was shared in chat. Never commit it.
- Set strong database/API key scopes, restrict Web platform origins, and configure email and OAuth redirects before deployment.
- Account sessions are created on Appwrite. The browser obtains a short-lived JWT and sends it to `/api/session`, which verifies it before setting the app's HTTP-only cookie. The server revalidates that JWT on each data request.
- The Appwrite API key bypasses Appwrite row permissions, so all database access stays server-side and routes must retain their explicit authorization checks.
