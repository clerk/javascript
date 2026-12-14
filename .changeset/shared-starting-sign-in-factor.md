---
'@clerk/shared': patch
---

Move the rule that picks which first factor `<SignIn />` and reverification open on into `@clerk/shared` so `@clerk/mosaic` can use it too. No behavior change.
