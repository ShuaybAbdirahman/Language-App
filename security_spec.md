# LinguaMaster Platform Firestore Security Specification

## 1. Data Invariants
1. **Owner-Isolated PII (`/users/{userId}`)**: Only the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) or an authorized Admin may read/write private user documents. Clients CANNOT self-modify `subscriptionTier`, `subscriptionPlan`, or `subscriptionStatus` on update (server/admin billing verification only).
2. **Subcollections**: `lessonProgress`, `vocabProgress`, `conversations`, `messages`, `assessments`, and `calendarEvents` require parent `/users/{userId}` existence and strict `userId == request.auth.uid` ownership.
3. **Verifiable Certificates (`/certificates/{certId}`)**: Publicly gettable by exact ID for QR verification (no email/PII stored), creatable only by verified owner with `accredited == false`, `revoked == false`, `finalScore >= 70`, and updatable/revocable ONLY by Admins.
4. **Anti-Cheat Leaderboard (`/leaderboardProfiles/{userId}`)**: PII-free public entries; students cannot set `flagged: true` or jump `xpPoints` by more than `250` per update.
5. **Community & Language Rooms (`/communityPosts`, `/languageRooms`, `/safetyReports`)**: Posts/rooms store public display names/levels only; announcements and moderation hides (`hiddenByModerator`) are Admin/Moderator-gated; `safetyReports` are write-by-reporter, read/update-by-Admin/Moderator only.
6. **RBAC Admin Controls (`/admins/{userId}`, `/platformConfig/{configId}`, `/announcements`, `/catalogLessons`)**: Super Admin bootstrapped via verified email `engshuaybabdirahman@gmail.com`; role-based helpers (`isAdmin()`, `isSuperAdmin()`, `isContentAdmin()`, `isModerator()`) gate administrative mutations.
7. **Eight Pillars Enforcement**: Every string has `.size()`, every ID matches `^[a-zA-Z0-9_\-]+$`, every `allow list` validates `resource.data`, every timestamp matches `request.time`, and every `allow update` wraps `isValid*()` + `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated PII read**: Unauthenticated client reading `/users/alice`.
2. **Client self-upgrade to Pro**: Student `alice` updating `/users/alice` with `subscriptionTier: "pro"`.
3. **Unverified email write**: User with `email_verified: false` creating `/users/alice` or `/communityPosts/p1`.
4. **Admin spoofing**: Non-admin user creating `/admins/bob` with `role: "super_admin"` or matching admin email with `email_verified: false`.
5. **Leaderboard XP cheat**: `alice` updating `/leaderboardProfiles/alice` jumping `xpPoints` from `100` to `50000`.
6. **Fake certificate forgery**: `alice` creating `/certificates/c1` with `accredited: true` or `finalScore: 45`.
7. **Unauthorized announcement**: Non-admin student posting `/communityPosts/p2` with `category: "announcement"` or writing `/announcements/a1`.
8. **Pricing tampering**: Non-admin student modifying `/platformConfig/pricing` to `monthlyPriceUsd: 0`.
9. **Safety report snooping**: Student `bob` reading or listing `/safetyReports` submitted by `alice`.
10. **Shadow / ghost field injection**: Writing any extra undeclared key (`isAdmin: true`, `credits: 999`) to any collection.
11. **Oversized ID / string DoS**: Injecting a 200-char doc ID or `../evil` path traversal string, or a 10,000-char body.
12. **List scraping across users**: Non-admin listing `/users` or `/certificates` of other students.
