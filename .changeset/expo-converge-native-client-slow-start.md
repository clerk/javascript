---
'@clerk/expo': patch
---

Fix the JS SDK staying signed out while native components are signed in after a slow app start. When the native SDK takes longer than usual to start, the JS SDK now switches to the native SDK's client and session once it is ready, so native sign-in no longer fails with `session_exists`.
