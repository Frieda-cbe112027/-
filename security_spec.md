# Security Specification & Hardened Rules Audit

## 1. Data Invariants
1. All `/users/{userId}` documents store PII (`email`, `displayName`, `photoURL`) and are strictly readable and writable ONLY by the verified authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. All `/users/{userId}/trips/{tripId}` documents must carry `ownerId == request.auth.uid`, match path `userId == request.auth.uid`, validate `isValidId(tripId)` and `isValidTripPlan(incoming())`, and enforce server timestamps (`request.time`).
3. All `/users/{userId}/trips/{tripId}/expenses/{expenseId}` subcollection documents must satisfy Master Gate verification (`exists(/databases/$(database)/documents/users/$(userId)/trips/$(tripId))`), carry `ownerId == request.auth.uid` and `tripId == tripId`, and strictly enforce numeric/string bounds.
4. `ownerId`, `uid`, `tripId`, and `createdAt` are immutable after creation.

## 2. Adversarial "Dirty Dozen" Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/u1/trips/t1`.
2. Authenticated user `u2` reading `/users/u1/trips/t1` or `/users/u1`.
3. Unverified email (`email_verified == false`) attempting to create a trip or expense.
4. Identity spoofing: `u1` creating a trip under `/users/u1/trips/t1` with `ownerId: "u2"`.
5. Shadow field injection: `u1` creating a trip with extra ghost key `isAdmin: true`.
6. Resource poisoning: `u1` creating a trip with `tripId` of 300 characters or invalid characters (`../bad`).
7. Timestamp spoofing: `u1` creating an expense with backdated client `createdAt`.
8. Oversized title string (> 160 chars) on TripPlan or ExpenseRecord.
9. Orphaned expense write: creating an expense under a non-existent `tripId`.
10. Invalid expense amount (`amount: -50` or string `"100"`).
11. Mutating immutable `ownerId` or `createdAt` during an update.
12. Blanket list query by `u2` on `/users/u1/trips` or `/users/u1/trips/t1/expenses`.
