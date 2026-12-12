---
'@clerk/shared': patch
---

Fix `ClerkOfflineError.is()` and `isClerkRuntimeError()` returning `false` for errors thrown by `clerk-js` loaded from Clerk's CDN.
