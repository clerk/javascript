---
'@clerk/shared': patch
---

`user_locked` errors now include `meta.lockoutExpiresInSeconds`, the number of seconds until the locked account can try to sign in again. Custom flows can use it to show their own message or countdown instead of rendering `longMessage`.
