---
'@clerk/electron': patch
---

Finish loading Clerk when the Clerk UI script takes longer than 15 seconds to arrive. Previously, Clerk stayed unloaded until the window was reloaded.
