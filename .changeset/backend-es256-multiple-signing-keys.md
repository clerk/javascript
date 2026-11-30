---
'@clerk/backend': minor
---

Add support for ES256-signed tokens and for instances with multiple signing keys.

- Tokens signed with ES256 are verified against EC keys from the JWKS and against a P-256 PEM `jwtKey`.
- Keys added to the JWKS are picked up by `kid`, and keys removed from the JWKS stop being trusted after the next refetch. Concurrent refetches share a single request.
- A JWK whose type or `alg` does not match the token's `alg` is rejected as an invalid signature (`token-invalid-signature`).
- When `jwtKey` is set but cannot verify a token's `alg` (a different key type or algorithm) and `secretKey` is set, the key for the token's `kid` is loaded from the JWKS instead. This makes a network request where `jwtKey` previously never did. A pinned `jwtKey` is still trusted while it is set, so update or remove `CLERK_JWT_KEY` when your signing keys rotate.
- A session cookie signed by a key that is no longer in the JWKS now triggers a handshake to refresh the session instead of signing the user out. Cookie requests that cannot perform a handshake are signed out with the new reason `session-token-kid-mismatch` instead of `jwk-kid-mismatch`.
- `JwksKeyJSON` adds optional `crv`, `x` and `y` fields for EC keys.
