---
'@clerk/react-router': patch
---

Read environment variables once per request in `clerkMiddleware()`, which lowers the time it adds to each request.
