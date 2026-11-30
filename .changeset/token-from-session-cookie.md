---
'@clerk/react': minor
'@clerk/shared': minor
---

Add the opt-in `experimental.tokenFromSessionCookie` option. When it is on and the page was server-rendered with auth state, `useAuth().getToken()` called before Clerk has loaded resolves with the session token from the `__session` cookie, so requests that need a token can start earlier on the first page load. Calls that pass `template`, `organizationId` or `skipCache`, and every call after Clerk has loaded, behave as before.
