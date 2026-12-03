---
'@clerk/backend': patch
---

`jwtKey` / `CLERK_JWT_KEY` accepts RSA public keys of any size, such as 3072-bit keys. A `jwtKey` also verifies RS384 and RS512 tokens signed by the same key.
