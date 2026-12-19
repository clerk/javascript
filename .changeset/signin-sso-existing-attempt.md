---
'@clerk/clerk-js': patch
---

Fix `signIn.sso()` in the Future API silently doing nothing for OAuth strategies when a sign-in already exists on the client (for example after a failed identifier attempt). It now prepares the first factor on the existing attempt and navigates to the provider, instead of resolving with `{ error: null }` without sending a request.
