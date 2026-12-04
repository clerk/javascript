---
'@clerk/mosaic': minor
'@clerk/nextjs': minor
---

Add `GoogleOneTap` to `@clerk/nextjs/preview`. On an instance with Google One Tap set up, it shows Google's One Tap prompt to signed-out visitors and signs them in or up with the Google account they pick. They stay on the current page unless `signInForceRedirectUrl`, `signUpForceRedirectUrl` or a `redirect_url` query parameter says otherwise. A user who needs another sign-in factor finishes on the sign-in page. A new user who still has to provide something, such as a username or legal consent, is sent to the sign-up page to finish. Only the new `SignUp` component, which is not exported yet, continues that sign-up; the current `<SignUp />` shows its start form.
