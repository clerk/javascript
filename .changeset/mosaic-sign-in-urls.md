---
'@clerk/shared': patch
'@clerk/ui': patch
---

No change in behavior for apps that use `@clerk/ui` or `@clerk/shared`. `<SignIn />` in `@clerk/ui` builds its Sign up and Join waitlist links as before, with the same `signUpUrl` and `waitlistUrl` precedence, the same query kept on each link, and the same `#/create` link in the combined sign-in-or-up flow.
