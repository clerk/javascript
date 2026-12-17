---
'@clerk/clerk-js': patch
---

Apply the Safari ITP cookie refresh when completing Google One Tap, Web3, and OAuth/SSO callback sign-ins.

Safari's ITP caps the client cookie at 7 days when it is issued from a fetch, so `setActive()` routes redirects through `/v1/client/touch` to restore the full lifetime. `handleGoogleOneTapCallback()`, `handleRedirectCallback()`, and `authenticateWithWeb3()` previously navigated to the undecorated destination URL, skipping the touch hop and leaving Safari sessions capped at 7 days.
