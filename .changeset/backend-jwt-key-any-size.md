---
'@clerk/backend': patch
---

`jwtKey` / `CLERK_JWT_KEY` accepts RSA public keys of any size, such as 3072-bit keys, given as a PEM (quoted or not), a bare base64 body or a base64url body. A `jwtKey` also verifies RS384 and RS512 tokens signed by the same key. `verifyJwt` reports a PEM key that can't be imported as an invalid signature (`token-invalid-signature`), and `hasValidSignature` returns `false` for it instead of throwing.
