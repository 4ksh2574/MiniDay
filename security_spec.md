# Security Specification & Dirty Dozen TDD

## 1. Data Invariants
- `/settings/celebration` is the sole public configuration document (`settingId == 'celebration'`). It holds zero PII (`email`, `phone`, `address`) and is publicly readable via `get` (`list` is denied to prevent collection scraping).
- Every create/update to `/settings/celebration` must atomically pair with a matching write to write-only `/publishTokens/celebration` containing the verified passcode and identical `request.time` timestamp (`getAfter` + `existsAfter`).
- `/publishTokens/{tokenId}` has `allow get, list, delete: if false;` so the passcode can never be read from Firestore.
- Every string field in `CelebrationSettings` has strict `minLength` and `maxLength` bounds; `targetIsoIst` must match exact `+05:30` ISO-8601 syntax; `updatedAt` must equal `request.time`.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Direct write to `/settings/celebration` without atomic `/publishTokens/celebration` write.
2. Atomic write with wrong passcode (`"0000"`) in `/publishTokens/celebration`.
3. Reading (`get` or `list`) `/publishTokens/celebration`.
4. Ghost field injection (`isAdmin: true`) on `/settings/celebration`.
5. Ghost field injection (`extra: "x"`) on `/publishTokens/celebration`.
6. Missing required field (`cardMessage` omitted) on `/settings/celebration`.
7. Oversized `cardMessage` (> 1500 chars) denial-of-wallet payload.
8. Invalid `targetIsoIst` format (`"not-a-date"` or missing `+05:30`).
9. Client-forged `updatedAt` timestamp (`updatedAt != request.time`) on either doc.
10. Mismatched `updatedAt` timestamp between `/publishTokens/celebration` and `/settings/celebration`.
11. Arbitrary `settingId` or `tokenId` document path (`/settings/evil_id`, `/publishTokens/evil_id`).
12. `list` query or `delete` on `/settings` or `/publishTokens`.
