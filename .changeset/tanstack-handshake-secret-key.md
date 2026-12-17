---
'@clerk/tanstack-react-start': patch
---

Fix users being signed out after a handshake when `secretKey` is passed to `clerkMiddleware()` instead of set as `CLERK_SECRET_KEY`.
