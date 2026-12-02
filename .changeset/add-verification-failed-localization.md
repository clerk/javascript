---
'@clerk/localizations': patch
'@clerk/shared': patch
---

Add `verification_failed` to `localization.unstable__errors` so TypeScript consumers can override the message without a type assertion.
