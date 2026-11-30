---
'@clerk/react': patch
---

Clerk components and auth state are ready sooner on first load. The Clerk UI bundle now downloads in parallel with `clerk-js` and the initial environment and client requests, instead of after them.
