---
'@clerk/mosaic': patch
---

`<SignUp />` shows the two-step verification task in its card when the new session needs it, as the existing `<SignUp />` does. Before, it sent the user to the sign-in page's task route.
