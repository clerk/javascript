---
'@clerk/clerk-js': patch
---

Add automatic browser device binding credential renewal, nonce challenge and clock-skew recovery, silent session discovery, suffix-aware relink handling, and terminal lost-key reset in `@clerk/clerk-js` when enabled by the instance environment.

Complete browser device approval after OAuth on proxied instances by visiting the Frontend API surface that holds the original key. Retry recovery after temporary storage or discovery failures and preserve the session when the approval page cannot verify the original key.

Resume signing without reloading the page when browser storage recovers after a stall during first-key setup.

Continue OAuth sign-in across hosted and proxied Frontend API addresses when the deployment uses host-only cookies.
