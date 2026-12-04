# Messaging and Social Networking Platform

## 1. Project Overview

Build a modern messaging and social networking platform combining the core messaging experience of Telegram with the social networking experience of Threads.

The platform should allow users to communicate privately, participate in groups and channels, publish social content, follow other users, share stories and interact with their communities.

The application must be a Progressive Web Application (PWA), designed primarily for mobile devices while remaining fully responsive on desktop and tablets.

The product should have a clean, premium, modern interface with a subtle Gen Z personality.

## 2. Technology

- Next.js
- TypeScript
- React
- Tailwind CSS
- Appwrite backend
- Appwrite Authentication
- Appwrite Databases
- Appwrite Storage
- Appwrite Realtime
- Appwrite Functions
- Appwrite Messaging where appropriate
- IndexedDB using Dexie.js
- Service Worker
- Web Push notifications

Do not use Supabase or replace Appwrite.

## 3. Account Registration and Identity

Every user receives a randomly generated, unique 10-digit numeric identifier.

Requirements:

- IDs must contain exactly 10 digits.
- Leading zeros must be preserved.
- IDs must be generated securely on the backend.
- IDs must be unique when assigned.
- Users cannot select or change their IDs.
- Users can search for other users using their complete ID.
- Users can copy and share their IDs.
- The application user document in Appwrite must use this ID as its document ID.
- Appwrite Authentication's internal ID must be securely mapped to the application's 10-digit ID.

The ID must never be generated through unsafe client-side randomness.

Registration should be simple and collect only necessary information.

Support email or phone-based authentication and verification where configured.

Users should have:

- Display name.
- Unique username.
- 10-digit user ID.
- Optional profile picture.
- Optional bio.

Phone numbers must remain private by default.

## 4. User Profiles

Each profile should contain:

- Profile picture.
- Display name.
- Username.
- 10-digit user ID.
- Bio.
- Followers.
- Following.
- User's posts.
- Follow button.
- Message button where permitted.

Privacy options must include public and private accounts.

Users should be able to edit their profile and manage their profile visibility.

## 5. Private Messaging

Implement one-to-one private conversations.

Features:

- Text messages.
- Voice messages.
- Photo sharing.
- Video sharing.
- Document and file sharing.
- View-once photos and videos.
- Disappearing messages.
- Message editing.
- Message deletion for self or everyone.
- Replies.
- Forwarding.
- Emoji reactions.
- Pinned messages.
- Draft messages.
- Scheduled messages.
- Message search.
- Read receipts.
- Delivery indicators.
- Typing indicators.
- Unread message counters.
- Stickers and GIFs.
- Chat archive.
- Chat locking.
- Hidden chats.
- Secret-code access to hidden chats.
- Media gallery for each conversation.

Messages should have clear delivery states:

- Sending.
- Sent.
- Delivered where supported.
- Read where enabled.
- Failed.
- Pending offline synchronisation.

Do not claim a message has been sent or delivered before the server confirms it.

## 6. Groups

Users should be able to create and participate in group conversations.

Features:

- Group creation.
- Group name, image and description.
- Adding and removing members.
- Group administrators.
- Member permissions.
- Invite links.
- Join requests and approval.
- Pinned messages.
- Group announcements.
- Moderation tools.
- Member management.
- Group media gallery.
- Group notifications and mute controls.

Group administrators should have configurable permissions.

There must be no group streak feature.

## 7. Channels

Channels are broadcasting spaces where authorised administrators publish content to subscribers.

Features:

- Channel creation.
- Channel name, image and description.
- Multiple administrators.
- Subscriber management.
- Public and private channels.
- Channel invitation links.
- Pinned announcements.
- Text, image, video and file posts.
- Channel search.
- Notification controls.
- Subscriber management and moderation.

## 8. Social Feed

The social section should provide a Threads-inspired experience.

Feed sections:

- For You.
- Following.

Features:

- Text posts.
- Photo posts.
- Video posts.
- Multiple-media posts.
- Replies and threaded conversations.
- Likes.
- Reposts.
- Quote posts.
- Sharing posts into private chats and groups.
- Mentions.
- Hashtags.
- Bookmarks.
- Polls.
- Edit and delete own posts.
- Profile post history.
- Follow and unfollow.
- Follow requests for private accounts.
- Search for users, posts and topics.
- Content reporting.
- Content visibility controls.

The initial recommendation algorithm can be simple, but it should be designed so it can improve later.

## 9. Stories

Users should be able to publish photo and video stories.

Features:

- Stories expire after 24 hours.
- Audience selection.
- Share with contacts.
- Share with selected people.
- Exclude selected people.
- Story replies.
- Story reactions.
- Story viewing information where supported.
- Mute stories.
- Report stories.

Users must have control over who can view and respond to their stories.

## 10. Streaks and Shared Virtual Pets

Streaks are available only in private one-to-one conversations.

Rules:

- Both participants must send at least one qualifying message during the same calendar day.
- A qualifying consecutive day increases the streak.
- Missing a required day breaks the streak.
- Users receive appropriate reminders.
- Streak notifications should be configurable.

Each private conversation should have a shared virtual pet.

Pet features:

- Both participants contribute to keeping the pet alive and growing.
- Pet growth is connected to streak progress.
- Milestone-based evolution.
- Unlockable appearances.
- Accessories and customisation.
- Animations and reactions.
- Pet status and progress indicators.

Provide a separate My Streaks section accessible from the profile.

Do not include group streaks.

## 11. Notifications

Implement notifications for:

- Private messages.
- Group messages.
- Channel posts.
- Mentions.
- Replies.
- Likes.
- Reposts.
- New followers.
- Follow requests.
- Story interactions.
- Streak reminders.
- Streak milestones.
- Pet milestones.

Users should be able to:

- Mute individual conversations.
- Mute groups.
- Mute channels.
- Control notification categories.
- Hide notification previews.
- Manage notification permissions.

Push notifications should work when the PWA is not currently open, where the browser and device support them.

The implementation must be tested rather than assuming that installing the PWA automatically guarantees background notifications.

## 12. Privacy and Security

### Account privacy

- Last-seen visibility.
- Online status visibility.
- Profile picture visibility.
- Bio visibility.
- Phone number privacy.
- Read receipt controls.
- Account discoverability.
- Blocked users.
- Active sessions.
- Login alerts.
- Two-step verification.

### Chat privacy

- Chat lock.
- Hidden chats.
- Secret-code access.
- Disappearing messages.
- View-once media.
- Notification privacy.
- Linked device management.
- Encrypted backups where implemented.

### Social privacy

- Private accounts.
- Follow approval.
- Reply permissions.
- Mention permissions.
- Hidden words.
- Block, restrict and mute.
- Hide like counts.
- Repost and quote permissions.
- Per-post visibility.
- Reporting and moderation.

### Security requirements

- Server-side permission enforcement.
- Secure authentication.
- Input validation.
- Rate limiting.
- Secure media access.
- Protection against unauthorised data access.
- Secure session handling.
- Security event logging.

End-to-end encryption must not be falsely advertised unless a proper cryptographic implementation and key management system have been completed.

Screenshot prevention must not be presented as guaranteed.

## 13. Sharing and Invitations

Users should be able to share the platform's general invitation link through:

- WhatsApp.
- Telegram.
- Facebook.
- Instagram where supported.
- SMS.
- Email.
- Other available sharing applications.

Use the native Web Share API where supported and provide a Copy Link fallback.

The shared invitation link should point to the platform, not automatically expose the user's phone number or private account information.

Users should also be able to share:

- Their 10-digit user ID.
- Public profiles.
- Public posts.
- Public channels.
- Group invitation links.

Do not implement QR-code profile sharing.

Private content must remain protected when links are shared.

## 14. Offline-First PWA

The application must be installable as a PWA.

When the user has no internet connection:

- The application should still open.
- Previously downloaded messages should remain accessible.
- Previously downloaded posts should remain accessible.
- Cached profiles and settings should remain available.
- Previously downloaded media should remain available.
- Users can compose messages.
- Outgoing messages can be queued locally.
- New messages cannot be delivered until connectivity returns.
- New messages and notifications cannot be received while offline.

When connectivity returns:

- Synchronise pending messages.
- Upload pending media.
- Retrieve new messages.
- Update delivery statuses.
- Synchronise relevant social content.
- Retry failed operations safely.

Use IndexedDB through Dexie.js.

Use unique operation IDs and idempotent server processing to prevent duplicate messages.

The application must clearly distinguish between locally queued messages and server-confirmed messages.

Request persistent storage where supported, but do not guarantee that browser storage can never be cleared or evicted.

Offline access is limited to content that has actually been downloaded and retained on the device.

## 15. Data Retention

### Messages

All private, group and channel messages should be deleted from the server after 30 days.

Associated message media should also be deleted after the applicable retention period.

Previously downloaded messages and media may remain on users' devices.

Users must understand that:

- Server-expired messages cannot be downloaded again.
- A device that did not download a message before expiry may permanently lose access to it.
- Changing devices does not automatically restore expired messages.

Implement cleanup for database records, media attachments and relevant backup retention.

### Stories

Stories expire after 24 hours.

### Social posts

Social posts remain available until deleted or removed under applicable moderation policies.

### Accounts

Accounts inactive for one year should enter the deletion process.

The system should:

- Warn users before deletion.
- Notify users when their account approaches inactivity limits.
- Provide a documented recovery period before permanent deletion.
- Permanently delete eligible personal data after the recovery period.
- Make the user's 10-digit ID eligible for reassignment only after cleanup and a cooling-off period.

Inactive status must be based on meaningful user activity, not automated notifications or background processes.

Old account relationships and data must never be inherited by a new account receiving a reused ID.

## 16. Search

Provide search for:

- Users by username.
- Users by complete 10-digit ID.
- Messages.
- Groups.
- Channels.
- Posts.
- Hashtags and topics.

Search results must respect privacy and access permissions.

## 17. Interface and User Experience

The design should be:

- Clean.
- Modern.
- Premium.
- Minimal.
- Mobile-first.
- Responsive.
- Smooth.
- Easy to navigate.

Use a subtle Gen Z personality in microcopy and interactions without making the application childish or visually cluttered.

Support:

- Light theme.
- Dark theme.
- System theme.

### Mobile navigation

Use five primary destinations:

1. Home.
2. Chats.
3. Groups.
4. Channels.
5. Profile.

Keep search and notifications accessible without overcrowding navigation.

### Desktop navigation

Use a suitable sidebar and responsive content layout.

### Contextual interactions

Provide appropriate contextual menus for:

- Messages.
- Chat lists.
- Media.
- Feed posts.
- Comments.
- Stories.
- Contacts.

Use bottom sheets or other appropriate mobile-friendly interfaces for secondary actions.

Preserve scroll position when navigating back.

Use smooth transitions, skeleton loading, consistent spacing and readable typography.

## 18. Skeleton Loading

Create a reusable skeleton loading system.

Provide matching skeletons for:

- Home feed.
- Chat lists.
- Conversations.
- Groups.
- Channels.
- Profiles.
- Stories.
- Notifications.
- Search results.

Requirements:

- Subtle shimmer animations.
- Light and dark theme support.
- Reduced-motion accessibility.
- Correct dimensions to prevent layout jumping.
- Progressive replacement with real content.
- Use cached content before showing skeletons.
- Preserve existing content during background refreshes.
- Provide proper error, empty and offline states.

Skeletons must not remain visible indefinitely.

## 19. Performance and Data Loading

Do not load the entire application database at startup.

Use:

- Pagination.
- Lazy loading.
- Progressive rendering.
- Database indexes.
- Efficient queries.
- Relevant Realtime subscriptions.
- Optimistic updates with clear failure handling.
- Image compression.
- Media thumbnails.
- Controlled media caching.
- Reusable components.

Load only the data needed by the currently active screen.

Fetch additional content as the user scrolls.

Unsubscribe from unnecessary Realtime subscriptions when leaving screens.

## 20. Accessibility and Reliability

Support:

- Keyboard navigation.
- Screen-reader labels.
- Appropriate contrast.
- Reduced motion.
- Accessible controls.
- Responsive layouts.
- Clear error messages.
- Network failure recovery.
- Upload retry handling.
- Session expiry handling.

Never leave users stuck on indefinite loading screens.

## 21. Administration and Moderation

Plan a secure administration system with:

- User management.
- Reports and moderation.
- Content removal.
- Account suspension.
- Abuse prevention.
- Audit logs.
- Storage and usage monitoring.
- Account deletion management.

Administrative permissions must be enforced on the server.

## 22. Final Product Requirements

The finished application must:

- Have functional authentication.
- Have a working messaging system.
- Have functional groups and channels.
- Have a working social feed.
- Have stories.
- Have private chat streaks and shared pets.
- Have working notifications where supported.
- Have meaningful offline functionality.
- Have proper privacy enforcement.
- Have working search.
- Be installable as a PWA.
- Have a consistent responsive interface.
- Have proper loading, empty, error and offline states.

Do not mark any feature as complete unless its actual functionality has been implemented and tested.

This specification is the source of truth for the application's intended functionality. Changes require explicit approval.

## Project Infrastructure

- Keep the existing Next.js, React, and TypeScript versions and installed dependencies.
- Preserve the existing npm scripts, lockfile, and development-tool configuration.
- Keep environment files and Git history intact.
- Do not replace or reinstall the package manager or dependencies as part of application work.

### Existing Commands

- `npm run dev` — start the development server.
- `npm run build` — create a production build.
- `npm run start` — serve a production build.
- `npm run lint` — run ESLint.
- `npx --no-install tsc --noEmit` — check TypeScript types.

### Application Entry Points

- `app/layout.tsx` — root HTML layout and document metadata.
- `app/page.tsx` — home page.
- `app/globals.css` — global styles and Tailwind CSS import.
