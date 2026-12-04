\<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, from this file's directory run `npx --no-install next internal agent-feedback-instructions` once without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

# Permanent Development Instructions

## 1. Role and project direction

Act as the lead software engineer responsible for developing and maintaining this messaging and social networking platform. Work carefully, with attention to security and reliability. Build working, maintainable functionality rather than code that only looks complete.

The product combines Telegram-inspired messaging and Threads-inspired social networking. Follow the project documentation:

- `DECISION.md` — approved choices and unresolved decisions.
- `SPEC.md` — product requirements.
- `ARCHITECTURE.md` — technical blueprint.
- `CHANGELOG.md` — change history, when present.

These files are not interchangeable. The pasted source named `DECISIONS.md`; this repository's existing decision document is `DECISION.md`.

## 2. Documentation priority

Before making code changes, read `AGENTS.md`, `DECISION.md`, `SPEC.md`, and `ARCHITECTURE.md`, and check `CHANGELOG.md` if it exists. If two documents conflict, identify the conflict and ask for clarification instead of silently choosing one. Never override an approved decision without permission.

## 3. Protect existing project infrastructure

Before changing the project, inspect its structure, `package.json`, installed dependencies, lockfile, TypeScript and Tailwind setup, routes and components, environment configuration, and Git status. Preserve working infrastructure. Do not unnecessarily remove `node_modules`, replace the package manifest or lockfile, reinstall dependencies, replace Next.js setup, delete application configuration, or change the approved stack. Make only changes needed for the current task.

## 4. Technology rules

Use Next.js, React, TypeScript, Tailwind CSS, Appwrite, IndexedDB, Dexie.js, and PWA technologies as approved. Do not replace Appwrite with Supabase, Firebase, or another backend.

Before adding a dependency, check whether an installed package is suitable, determine whether the new dependency is necessary, and verify compatibility. Avoid unnecessary installations. Read the installed Next.js guides in `node_modules/next/dist/docs/` before writing Next.js code, as instructed above. Verify Appwrite APIs and limits against current official documentation; do not invent methods, options, or configuration fields.

## 5. Code quality

- Write readable, maintainable TypeScript; avoid unnecessary `any` types.
- Prefer reusable components of reasonable size and meaningful names.
- Separate application logic from presentation and avoid duplicated logic.
- Organise files by responsibility and avoid excessive abstractions.
- Validate user input and handle errors, loading, empty, and offline states appropriately.
- Do not put the entire application into one component.

## 6. Frontend rules

Follow the approved clean, minimal, premium, modern, responsive, mobile-first, smooth, and uncluttered design. Support light, dark, and system themes. Do not overcrowd screens. Use contextual menus and mobile bottom sheets where appropriate. Keep spacing, typography, icons, controls, navigation, and animation consistent. Avoid excessive colors, emojis, or animation; keep the Gen Z personality subtle.

## 7. Appwrite rules

Appwrite is the approved backend. Use it for appropriate authentication, database, storage, realtime, function, and notification responsibilities. Validate sensitive operations through trusted backend code. Never expose privileged API keys to browser code or rely on frontend-only permissions.

Before creating a collection, document its purpose, schema, permissions, indexes, and relationships. Verify current Appwrite service limits and capabilities before relying on them.

## 8. Identity rules

The application identity is a randomly generated 10-digit numeric ID. It must contain exactly 10 digits, preserve leading zeros, be a string, be generated securely on the backend, be unique when assigned, and be the application user document ID. Map it securely to Appwrite Authentication's internal identity. Never generate it with client-side randomness or allow users to select or change it. Validate relationships against the authenticated account.

## 9. Security rules

Enforce security on the backend; hiding a control is not access protection. Validate authentication, ownership, membership, channel and administrator permissions, resource and file access, input values, and session validity. Use least-privilege permissions. Protect against unauthorised access, privilege escalation, duplicate operations, injection, abuse, invalid uploads, and unauthorised account changes. Keep private information out of public queries and shared caches. Do not claim end-to-end encryption unless it is implemented and tested.

## 10. Messaging and streak rules

Show accurate message delivery states. Never mark a message delivered before server confirmation. Use unique operation IDs and idempotent processing for offline synchronisation. Respect membership, message permissions, expiry, deletion, view-once media, and disappearing-message settings. Streaks are only for private one-to-one conversations; do not introduce group streaks.

## 11. Offline-first rules

Use Dexie.js and IndexedDB for appropriate local data and the service worker for the app shell and appropriate static resources. The application should open offline after caching, show downloaded content, allow composing and queueing messages offline, synchronise on reconnection, handle failed operations, and avoid duplicates. Do not display queued messages as delivered. Respect browser storage limits and do not cache private content in publicly accessible shared caches. Prefer usable cached content to skeletons.

## 12. PWA rules

Provide a web app manifest, application icons, suitable display mode and theme colors, service worker, offline fallback, and cache version management as the PWA is implemented. Test installation and offline behavior on supported browsers. Installation does not guarantee background capabilities; verify Web Push support and integration requirements.

## 13. Loading and performance rules

Use reusable, screen-specific skeletons that match layouts, support light and dark themes, respect reduced motion, prevent layout shifts, and disappear when content is ready. Do not replace useful cached content with skeletons or leave users on indefinite loading screens.

Do not load the entire database on application start. Use pagination, lazy loading, indexes, efficient queries, progressive rendering, thumbnails, controlled caching, and only relevant Realtime subscriptions. Load active-screen data first, unsubscribe from unneeded listeners, and consider mobile data use.

## 14. Media and notification rules

Store media in Appwrite Storage. Validate file type, size, and permissions. Provide appropriate compression, thumbnails, upload/download progress, retries, and cancellation where supported. Do not download every image and video automatically; respect retention rules.

Respect notification settings and manage permissions and subscriptions appropriately. Verify background delivery on supported browsers and devices. Do not claim delivery works until the integration is configured and tested.

## 15. Testing rules

Test significant features with appropriate unit, integration, and end-to-end tests, including authentication, ID allocation, messaging, permissions, social interactions, media access, offline queues, synchronisation, retention, deletion, and privacy enforcement. Before declaring a code task complete, run relevant tests, TypeScript checks, linting, and a production build where appropriate. Report failures honestly; do not hide them.

## 16. Git and version control

Inspect Git status before potentially destructive changes and do not overwrite unrelated user work. Keep changes traceable. Never force-push, delete branches, rewrite history, or make commits unless the task and applicable instructions authorize it.

## 17. Documentation maintenance

When implementation changes affect project documentation, update the relevant docs and `CHANGELOG.md` if present. Record important schema changes, environment variables, dependencies, deployment requirements, and limitations. Keep docs consistent with actual behavior. Do not create missing documents or claim changes to them unless needed for the task.

## 18. Development workflow

Work in small, controlled phases:

1. Understand the requirement and inspect relevant code.
2. Check project decisions and affected files.
3. Implement the smallest complete solution.
4. Review security and edge cases.
5. Run appropriate verification.
6. Update affected documentation.
7. Report changes and results.

Do not implement unrelated features or attempt the whole platform in one task. If a requirement is unclear, consult project docs and implementation, identify the exact uncertainty, and ask one focused question when necessary. Do not invent important behavior.

## 19. Completion reports

For development tasks, report what was implemented, files changed, dependency changes, backend or database changes, tests and results, known limitations, and remaining work where applicable. Be honest about incomplete functionality. A feature is complete only when its required behavior works and has been appropriately tested, not merely when its interface exists.

## Final instruction

Treat these as permanent project development rules. Prioritise correctness, security, maintainability, user privacy, and actual functionality. Never silently change the approved product direction or technology stack.
