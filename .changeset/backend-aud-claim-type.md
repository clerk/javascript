---
'@clerk/backend': patch
---

When `audience` is configured, `verifyToken()` and `verifyJwt()` now reject tokens whose `aud` claim is not a string or an array of strings.
