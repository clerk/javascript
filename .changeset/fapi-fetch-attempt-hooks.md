---
'@clerk/clerk-js': patch
---

Add internal hooks that `@clerk/expo` uses to change each fetch attempt of a Frontend API request, so a retried request can carry a fresh device-binding proof. They have no effect on apps that do not register them.
