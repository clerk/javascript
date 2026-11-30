---
'@clerk/clerk-js': patch
---

When the Clerk UI bundle fails to load, Clerk no longer reports an unhandled promise rejection during `load()`. Mounting or opening a component still reports the load failure.
