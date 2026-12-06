---
'@clerk/expo': patch
---

Fix two startup issues with native components. When the app launches in the background before the keychain can be read, the JS SDK now waits for the app to open instead of starting from a stale cached token. When the JS SDK sees a native sign-out that never reached Clerk, it now clears its cached token, so the next launch doesn't sign the user back in.
