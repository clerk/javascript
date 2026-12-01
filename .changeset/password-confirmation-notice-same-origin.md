---
'@clerk/clerk-js': patch
'@clerk/ui': patch
---

The `<SignIn />` component no longer shows the password confirmation lockout message because of a URL parameter, so a crafted link can't make it claim an account is locked. The message still appears when sign-in opens on the same origin after the lockout. When sign-in is on another origin, such as the Account Portal, the user sees the account locked error after entering their email address or username.
