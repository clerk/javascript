---
'@clerk/shared': minor
---

Expose `meta.lockoutExpiresInSeconds` on `ClerkAPIError`. When a lockout has an expiry, `user_locked` errors hold the number of seconds until the account can try to sign in again, so custom sign-in flows can show their own message or countdown instead of rendering `longMessage`.
