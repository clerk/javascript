---
'@clerk/react': patch
---

Fix `<ClerkProvider Clerk={clerk}>` with an already loaded Clerk instance reporting `isLoaded: false` on the first render and `<ClerkLoaded>` never rendering. The provider now starts loaded with the session, user and organization from the preloaded instance. The loading control components keep matching the server-rendered output during hydration, then switch to the preloaded state.
