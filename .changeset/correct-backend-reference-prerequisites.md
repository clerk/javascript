---
'@clerk/backend': patch
---

Correct the documented Directory Sync prerequisites for `updateOrganization()` and clarify that `verifyToken()` requires `secretKey` whenever `jwtKey` is omitted, including when JWKS is cached.
