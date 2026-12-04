# Social & Chats

A mobile-first messaging and social networking platform is planned for this repository. Product requirements and engineering direction are documented before feature implementation.

## Project status

The application includes email/password registration and sign-in, server-side 10-digit ID allocation, Appwrite profile mapping, protected workspace routes, editable profile details and privacy preference, text and media one-to-one messaging, group and owner-published channel features, and initial social feed operations. Group and channel schemas and low-level Appwrite row/index operations have been verified. Email verification, social stories, notifications, and physical retention synchronisation are not implemented. Authenticated browser-to-server end-to-end tests remain outstanding.

## Documentation

- [`AGENTS.md`](./AGENTS.md) — development instructions.
- [`SPEC.md`](./SPEC.md) — product requirements.
- [`DECISION.md`](./DECISION.md) — approved decisions and unresolved questions.
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — planned technical architecture.
- [`CHANGELOG.md`](./CHANGELOG.md) — project history and changelog format.

## Technology baseline

The repository currently uses Next.js 16, React 19, TypeScript, and Tailwind CSS 4. Appwrite is integrated for server-side authentication and profile storage through its REST API; Dexie.js is part of the approved stack but is not installed yet. Existing installed versions and the lockfile are preserved.

## Development commands

- `npm run dev` — start the development server.
- `npm run build` — create a production build.
- `npm run start` — run a production build.
- `npm run lint` — run ESLint.
- `npx --no-install tsc --noEmit` — check TypeScript types.

`npm run db:setup` additively creates the `app_users`, `messages`, `blocks`, `groups`, `group_members`, `group_messages`, `channels`, `channel_members`, and `channel_posts` TablesDB tables and their indexes in the configured Appwrite database. The setup and group/channel schema were verified against the configured database. `appwrite:local-platform` remains unavailable because its setup script is not part of this feature.

## Environment configuration

`.env.example` lists the Appwrite settings. Keep real secrets in local environment files and out of Git. The Appwrite API key is used only in server code and must never receive a `NEXT_PUBLIC_` prefix.

The API key needs `sessions.write`, `users.write`, `databases.read`, `tables.read`, `tables.write`, `columns.read`, `columns.write`, `indexes.read`, `indexes.write`, `rows.read`, and `rows.write`. Keep its scopes as narrow as Appwrite allows. Run `npm run db:setup` after configuring the environment; it creates tables in the existing configured database.

All configured data tables have row security enabled and no public table or row permissions. The server accesses them with the API key. The 10-digit application ID is the profile row ID, and `authUserId` maps the separate Appwrite Authentication ID. The auth limiter is currently process-local and must be replaced with a shared rate limiter before public deployment. Email verification is not implemented. Profile editing supports display name, bio, and private-account preference; username and ID are fixed. Bio length, username format, and the 4,000-character text limit are provisional. Private recipients cannot receive a first message until a chat-request/approval flow is defined. Group/channel message expiry is hidden on reads but physical cleanup is not implemented. Group/channel membership and subscription, invitations, moderation, and media are incomplete.

## PWA foundation

The app includes a web manifest, a service worker, and a static offline page. The service worker caches only the offline page, the public SVG icon, and versioned Next.js static assets. It does not cache API responses or private user content. Device-specific installation and background notification behavior still need to be tested.

## Development approach

Build the project in the phases in `ARCHITECTURE.md`. Implement one working slice at a time, verify it, and record meaningful changes in `CHANGELOG.md`. Do not mark planned features complete until their behavior has been implemented and tested.
