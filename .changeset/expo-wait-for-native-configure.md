---
'@clerk/expo': minor
---

With native components installed, Clerk now waits for the native SDK to finish starting up before it sends any request, instead of falling back to the app's token cache after 3 seconds. A slow native startup no longer signs the user into a different client than the native views show, but Clerk takes as long to load as the native SDK takes to start. If the native SDK has not started after the app has been open for 10 seconds, Clerk logs an error and keeps waiting. Clerk still uses the app's token cache when the native SDK fails to start.
