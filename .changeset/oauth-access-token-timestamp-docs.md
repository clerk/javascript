---
'@clerk/backend': patch
---

Clarify the units for `IdPOAuthAccessToken` timestamps. `idPOAuthAccessToken.verify()` returns Unix seconds. When `authenticateRequest()` verifies a JWT in the SDK, the timestamps derived from that JWT use Unix milliseconds.
