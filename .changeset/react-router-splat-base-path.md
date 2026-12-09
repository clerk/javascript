---
'@clerk/react-router': patch
---

Fix the base path of `<SignIn />`, `<SignUp />`, `<UserProfile />` and `<OrganizationProfile />` when the route path contains the current sub-path, for example `/account-security/*` at `/account-security/security`.
