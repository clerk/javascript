---
'@clerk/nuxt': patch
---

Fix `clerkMiddleware` returning a 500 for request paths like `//%5coast.me`. These now return a 400 Bad Request.
