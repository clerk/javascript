---
'@clerk/backend': minor
---

Add experimental `users.sendEmail(userId, params, options)`, which sends a transactional email to a user's primary email address. It sends the same request as `emails.create()` with `to: { userId }`.
