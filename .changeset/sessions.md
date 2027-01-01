---
"@clerk/clerk-js": patch
---

Allow subsequent calls to user.getSessions() to retry after a failed request while continuing to return an empty array on failure.
