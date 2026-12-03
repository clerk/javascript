---
'@clerk/backend': minor
---

Tokens signed with ES256 are no longer accepted. `jwtKey` no longer accepts P-256 public keys; if you set one, use your instance's RSA public key from the Clerk Dashboard or remove `jwtKey`. `signJwt` and `verifyJwt` no longer accept `ES256`.

A configured `jwtKey` is always used to verify and no longer falls back to loading the key from the JWKS.
