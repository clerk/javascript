---
'@clerk/backend': minor
---

`jwtKey` and the `CLERK_JWT_KEY` environment variable now accept more than one public key, so tokens keep verifying while your instance rotates its signing key. Separate the keys with commas, or pass an array of keys to `jwtKey`. A token is accepted if any of the keys verifies it, and an entry that is not a valid public key is skipped.

Update `@clerk/backend` in every service before you add a second key: earlier versions cannot read more than one key and may reject every token.
