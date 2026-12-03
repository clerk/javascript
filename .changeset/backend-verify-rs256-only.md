---
'@clerk/backend': minor
---

The ES256 support added in 2.34.0 is removed, and tokens signed with ES256 are no longer accepted. `jwtKey` no longer accepts P-256 public keys; if you set one, use your instance's RSA public key from the Clerk Dashboard or remove `jwtKey`. `signJwt` and `verifyJwt` no longer accept `ES256`.

A configured `jwtKey` is always used to verify and no longer falls back to loading the key from the JWKS.
