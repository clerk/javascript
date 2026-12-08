---
'@clerk/react-router': patch
---

Fix a 500 error on signed-out requests when a loader or action returns a response with immutable headers, such as the result of `fetch()` or `Response.redirect()`.
