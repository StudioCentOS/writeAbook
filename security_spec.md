# Security Specification — Laboratorio Editoriale Firestore Rules

## 1. Data Invariants
- Every `BookProject` in `/books/{bookId}` must have a verified `ownerId` matching `request.auth.uid` on creation, immutable `ownerId`/`ownerEmail`/`createdAt`, server-enforced `request.time` timestamps, and bounded string/array sizes.
- Only the `ownerId` or a verified collaborator listed in `collaboratorEmails` (`size <= 5`) may read or update `/books/{bookId}` and its subcollections (`chapters`, `sources`, `messages`).
- Every subcollection document (`BookChapter`, `SourceEntry`, `InterviewMessage`) enforces the Master Gate via `get(/databases/$(database)/documents/books/$(bookId))` and must keep `bookId` matching the parent path.
- Approved chapters (`status == 'approvata'`) cannot be edited directly in place; they must first be explicitly unlocked (`status` changed from `'approvata'` to `'revisione'` with only `['status', 'updatedAt']` modified).

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read/write on `/books/book1`.
2. Unverified email (`email_verified: false`) accessing another user's book as collaborator via `collaboratorEmails`.
3. Identity spoofing: user A creating `/books/book1` with `ownerId: "userB"`.
4. Shadow/ghost field injection: creating `/books/book1` with extra key `isAdmin: true`.
5. Client timestamp forgery: creating `/books/book1` with backdated `createdAt`.
6. Resource poisoning: creating `/books/very_long_id_...` (> 128 chars) or invalid characters (`$bad`).
7. Oversized payload: setting `bookConcept` > 4000 chars or `collaboratorEmails` > 5 items.
8. Owner hijacking: collaborator trying to change `ownerId` or `collaboratorEmails` on update.
9. Orphaned subcollection write: creating `/books/missing/chapters/ch1` without parent `/books/missing`.
10. Cross-book spoofing: creating `/books/book1/chapters/ch1` with `bookId: "book2"`.
11. Unauthorized edit of approved chapter: modifying `content` while `existing().status == 'approvata'`.
12. Blanket query scraping: `list` on `/books` by a user who is neither `ownerId` nor in `collaboratorEmails`.
