---
'@clerk/backend': minor
'@clerk/nextjs': minor
---

Set `poppy.apis` in `clerkMiddleware()` to publish additional APIs in `/.well-known/poppy.json`. An application entry replaces the entire Clerk entry with the same URL. Use `poppy: true` to serve Clerk's metadata unchanged.
