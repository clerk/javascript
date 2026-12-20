---
'@clerk/clerk-js': patch
---

Fix the session token cache dropping every token when the device clock runs fast. A token this client just minted is now aged from when it was cached, so the poller no longer mints a new token on every tick on fast-clock devices.
