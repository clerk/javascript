---
'@clerk/ui': minor
'@clerk/mosaic': minor
'@clerk/shared': patch
---

`<SignIn />` now sends a signed-in user on to the OAuth consent screen without showing the sign-in form when Clerk's OAuth authorization endpoint asks for it. This applies to multi-session applications that host their own consent page: a user who is already signed in no longer has to sign in again to authorize an OAuth application, and can change account from the consent screen.
