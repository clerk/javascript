---
'@clerk/shared': patch
'@clerk/ui': patch
---

No change in behavior for apps that use `@clerk/ui` or `@clerk/shared`. `<SignUp />` in `@clerk/ui` builds its Sign in and Join waitlist links as before, with the same `signInUrl` and `waitlistUrl` precedence and the same query kept on each link.
