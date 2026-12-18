---
"@clerk/clerk-js": patch
"@clerk/shared": patch
---

Fix `signUp.hasPassword` returning `undefined` for sign-up API responses by reading `password_enabled`, while preserving support for legacy `has_password` snapshots.
