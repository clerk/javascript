---
'@clerk/react': patch
---

Fix `<RedirectToSignIn />` and `<RedirectToSignUp />` setting `redirect_url` to the sign-in or sign-up page itself in development when the app uses React `<StrictMode>` with `routerPush`/`routerReplace`. After signing in or signing up, users now return to the page they asked for instead of staying on the sign-in or sign-up page.
