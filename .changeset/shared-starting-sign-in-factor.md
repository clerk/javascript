---
'@clerk/shared': patch
'@clerk/ui': patch
---

No change in behavior for apps that use `@clerk/ui` or `@clerk/shared`. `<SignIn />` and reverification in `@clerk/ui` pick the first factor they open on with the same rule as before, which now lives in `@clerk/shared`.
