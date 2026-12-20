---
'@clerk/clerk-js': patch
---

Fix intermittent `dev-browser-missing` sign-outs on development instances. Rewriting the `__clerk_db_jwt` cookies no longer removes them before writing the new values, so a request sent during the rewrite still carries a complete dev browser cookie set.
