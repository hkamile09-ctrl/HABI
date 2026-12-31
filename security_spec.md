# Crescendo — Security Specification (Phase 0 TDD)

## 1. Data Invariants
- All user-owned data lives strictly under `/users/{userId}/...`.
- Every read and write requires `request.auth != null && request.auth.uid == userId`.
- All write operations require `request.auth.token.email_verified == true`.
- Every document stores `ownerId` matching `request.auth.uid` (immutable after create).
- Every document stores `createdAt` (equal to `request.time` on create, immutable on update) and `updatedAt` (equal to `request.time` on create and update).
- No base64 image blobs are stored in Firestore; visual assets stay client-side or download-only.
- All document IDs match `^[a-zA-Z0-9_\-]+$` and are `<= 128` characters.
- All arrays have strict `.size()` upper bounds and element type check on index `0` when non-empty.
- Every `list` rule enforces `resource.data.ownerId == request.auth.uid`.
- Every `update` rule begins with `isValid[Entity](incoming())` and uses `affectedKeys().hasOnly([...])`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read of `/users/alice/channelKits/kit-1` -> DENIED.
2. Cross-user read: `bob` reading `/users/alice/profile/info` (PII leak) -> DENIED.
3. Unverified email write: `alice` (`email_verified: false`) creating `channelKits/kit-1` -> DENIED.
4. Identity spoofing: `alice` creating `channelKits/kit-1` with `ownerId: "bob"` -> DENIED.
5. Ghost / shadow field: `alice` creating `profile/info` with extra field `isAdmin: true` -> DENIED.
6. ID poisoning: `alice` creating `channelKits/` with a 200-char ID or invalid chars `kit/../../x` -> DENIED.
7. Client timestamp spoofing: `alice` creating `audits/a1` with `createdAt: 2020-01-01T00:00:00Z` instead of `request.time` -> DENIED.
8. Oversized string DoW: `alice` creating `scripts/s1` with a 5,000-char `title` -> DENIED.
9. Array flooding: `alice` creating `channelKits/kit-1` with 200 `channelTags` -> DENIED.
10. Value poisoning on update: `alice` updating `channelKits/kit-1` with `selectedNameIndex: "hacked"` -> DENIED.
11. Immutable field mutation: `alice` updating `autopilotPlans/p1` trying to change `ownerId` or `createdAt` -> DENIED.
12. Unscoped list query: `bob` listing `/users/alice/scripts` -> DENIED.

## 3. Verification
See `firestore.rules.test.ts` and `eslint.config.js` (`@firebase/eslint-plugin-security-rules`).
