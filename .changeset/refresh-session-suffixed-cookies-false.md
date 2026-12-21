---
'@clerk/backend': patch
---

Fix `sessions.refreshSession()` dropping `suffixed_cookies: false`, so the Backend API now receives the explicit value instead of falling back to its default.
