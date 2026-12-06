---
'@clerk/expo': patch
---

Fix two startup issues with native components. When the app launches in the background before the keychain can be read, the JS SDK now waits for the app to open instead of starting from a stale cached token. A native sign-out that never reached Clerk no longer signs the user back in on the next launch.
