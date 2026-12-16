---
'@clerk/clerk-js': patch
---

Add automatic browser device binding credential renewal, nonce challenge and clock-skew recovery, silent session discovery, suffix-aware relink handling, and terminal lost-key reset in `@clerk/clerk-js` when enabled by the instance environment.

Complete browser device approval after OAuth on proxied instances by visiting the Frontend API surface that holds the original key.
