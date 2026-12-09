---
'@clerk/react-router': patch
---

Keep `Date`, `Promise` and other non-JSON values intact when the `rootAuthLoader()` callback returns `data()`. The loader now returns the `data()` value with the Clerk state added, instead of a JSON `Response`.
