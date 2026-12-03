---
'@clerk/backend': minor
---

Session, handshake and machine tokens are verified with RS256 only. Tokens signed with ES256 are rejected with `token-invalid-algorithm`, `jwtKey` no longer accepts P-256 public keys, and `signJwt` / `verifyJwt` no longer accept `ES256`.

A configured `jwtKey` is always used to verify and no longer falls back to loading the key from the JWKS.
