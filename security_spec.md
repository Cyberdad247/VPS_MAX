# Camelot-OS World Tree — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership**: Every document in `researchRuns`, `chatThreads`, `hermesMemories`, and `creativeAssets` MUST store `ownerId == request.auth.uid` and can only be read, listed, updated, or deleted by its owner.
2. **PII Isolation**: `/users/{userId}` contains `email` and is readable (`get`) ONLY by `request.auth.uid == userId`. Collection `list` on `/users` is strictly denied (`if false`).
3. **Master Gate**: `/chatThreads/{threadId}/messages/{messageId}` requires a synchronous `get()` on parent `/chatThreads/{threadId}` verifying `ownerId == request.auth.uid` and `incoming().threadId == threadId`.
4. **Terminal State Lock**: `/researchRuns/{runId}` cannot be mutated once `existing().status == 'completed'`.
5. **Temporal Integrity**: All `createdAt` values on create MUST equal `request.time`; all `updatedAt` values on update MUST equal `request.time`; `createdAt` and `ownerId` are immutable after create.
6. **Verified Identity**: All writes mandate `request.auth.token.email_verified == true`.

## 2. Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: `request.auth == null` on `/chatThreads/t1`.
2. **Unverified Email Write**: `email_verified: false` creating `/researchRuns/r1`.
3. **Identity Spoofing**: User `u1` creating `/creativeAssets/a1` with `ownerId: "u2"`.
4. **PII Blanket Read**: User `u1` calling `get` on `/users/u2` or `list` on `/users`.
5. **Shadow / Ghost Field Injection**: Creating `/chatThreads/t1` with extra key `isAdmin: true`.
6. **Path ID Poisoning**: Creating `/researchRuns/../../etc/passwd` or 200-char ID.
7. **Resource Exhaustion (String Overflow)**: Writing `memoryMd` of 5,000 chars (exceeds 1,200 cap).
8. **Immutable Field Hijack**: Updating `/chatThreads/t1` to change `ownerId` or `createdAt`.
9. **Client Timestamp Forgery**: Creating `/creativeAssets/a1` with `createdAt` != `request.time`.
10. **Terminal State Mutation**: Updating `/researchRuns/r1` when `existing().status == 'completed'`.
11. **Orphaned Subcollection Write**: Creating `/chatThreads/nonexistent/messages/m1` where parent thread does not exist or belongs to `u2`.
12. **Blanket List Scraping**: Listing `/researchRuns` without `where('ownerId', '==', uid)`.
