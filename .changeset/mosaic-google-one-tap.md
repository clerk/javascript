---
'@clerk/mosaic': minor
'@clerk/nextjs': minor
'@clerk/react': minor
---

Add `GoogleOneTap` to `@clerk/nextjs/preview` and `@clerk/react/preview`. On an instance with Google One Tap set up, it shows Google's One Tap prompt to signed-out visitors and signs them in or up with the Google account they pick. They stay on the current page unless `signInForceRedirectUrl` or `signUpForceRedirectUrl` says otherwise. A user who needs another sign-in factor finishes on the sign-in page, and a new user who still has to provide something, such as a username or legal consent, finishes on the sign-up page. Both pages are opened at the same URLs the current `<GoogleOneTap />` uses, so the current `<SignIn />` and `<SignUp />` pick up where Google One Tap left off.
