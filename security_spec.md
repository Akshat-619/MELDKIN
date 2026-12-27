# MELDKIN Firestore Security Specification

## 1. Data Invariants
1. **Identity Integrity**: Every created document records its real creator (`uid`, `hostId`, `authorId`, `ownerId`, `leadId`, `creatorId`, `senderId`, `actorId`) strictly matching `request.auth.uid`, with `request.auth.token.email_verified == true`.
2. **PII Isolation**: User email addresses and private preferences live exclusively in `/users/{uid}`, readable/writable only by `uid == request.auth.uid`. Public directory cards live in `/publicProfiles/{uid}` with zero email fields.
3. **Host-Only Room Governance**: Only `rooms/{roomId}.hostId` (or a verified bootstrapped admin) can edit room title, category, vibe, capacity, settings, or delete a room. Non-hosts can only join/leave via their own `/rooms/{roomId}/members/{uid}` seat document and adjust `memberCount` atomically (`+-1`).
4. **Master Gate on Subcollections**: Every subcollection write (`members`, `messages`, `replies`, `votes`, `comments`, `likes`) verifies the parent document exists (and for private conversations, that `request.auth.uid` is in `participantIds`).
5. **Private Inbox & Notifications**: `/conversations` is readable only by the two listed `participantIds`. `/notifications` is readable/updatable/deletable only by `recipientId`.
6. **Immutable Ownership & Server Timestamps**: Creation timestamps and owner IDs cannot be altered on update; `createdAt` / `updatedAt` must equal `request.time`.
7. **Strict Key & Size Bounds**: Every document enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, and `.size()` limits on every string and array.

## 2. The "Dirty Dozen" Attack Payloads
1. **Identity Spoofing on Post**: Creating `/posts/p1` with `authorId: "someone-else"` -> `PERMISSION_DENIED`.
2. **Email PII Leak**: User B reading `/users/userA` -> `PERMISSION_DENIED`.
3. **Shadow Ghost Field on Profile**: Updating `/publicProfiles/userA` with `{ isVerified: true }` -> `PERMISSION_DENIED`.
4. **Host Takeover of Chilling Room**: Non-host updating `/rooms/r1` with `{ settings: { access: "locked" } }` -> `PERMISSION_DENIED`.
5. **Unauthorized Room Deletion**: Non-host deleting `/rooms/r1` -> `PERMISSION_DENIED`.
6. **Poisoned Document ID**: Creating `/posts/bad id!@#` or 200-char ID -> `PERMISSION_DENIED`.
7. **Oversized Message Body**: Creating `/rooms/r1/messages/m1` with 10,000-char `text` -> `PERMISSION_DENIED`.
8. **Fake Timestamp Injection**: Creating `/posts/p1` with client `createdAt` != `request.time` -> `PERMISSION_DENIED`.
9. **Private DM Snooping**: User C reading or listing `/conversations/userA_userB` or its messages -> `PERMISSION_DENIED`.
10. **Notification Snooping**: User B reading `/notifications` belonging to `recipientId: userA` -> `PERMISSION_DENIED`.
11. **Unverified Admin Spoof**: Token claiming admin email with `email_verified: false` -> `PERMISSION_DENIED`.
12. **Double-Like / Invalid Value Poisoning**: Writing `likeCount: "9999"` or updating `/posts/p1` without matching `likes` doc -> `PERMISSION_DENIED`.
