---
'@clerk/backend': minor
---

Add experimental `users.sendEmail(userId, params, options)`, which sends a transactional email to a user's primary email address. It is the same as `emails.create()` with `to: { userId }`. The new `SendUserEmailParams` type covers everything in an email except the recipient.
