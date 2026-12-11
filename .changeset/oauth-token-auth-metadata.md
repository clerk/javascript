---
'@clerk/backend': patch
---

`authenticateRequest().toAuth()` now exposes `expiration` as a Unix timestamp in milliseconds and `aud` as an array of audiences for OAuth access tokens. Each field is `null` when its value is unavailable.
