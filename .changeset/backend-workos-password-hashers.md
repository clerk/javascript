---
'@clerk/backend': patch
---

Add the `bcrypt_pbkdf2_sha1_workos`, `bcrypt_pbkdf2_sha256_workos`, `bcrypt_ssha_workos`, `bcrypt_ssha256_workos` and `scrypt_workos` values to the `PasswordHasher` type, so `createUser()` and `updateUser()` accept password hashes exported from WorkOS without a type error.
