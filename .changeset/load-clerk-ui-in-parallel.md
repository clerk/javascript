---
'@clerk/react': patch
---

Clerk components and auth state are ready sooner on first load. The Clerk UI bundle now downloads in parallel with `clerk-js` and the initial environment and client requests, instead of after them.

If the Clerk UI bundle fails to load, authentication still works: Clerk finishes loading, auth state and session tokens are available, and only Clerk's prebuilt components are unavailable. The failure is logged to the console.
