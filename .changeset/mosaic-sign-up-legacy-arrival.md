---
'@clerk/shared': patch
'@clerk/ui': patch
'@clerk/mosaic': patch
---

No change in behavior for apps that use `@clerk/ui` or `@clerk/shared`. `<SignUp />` in `@clerk/ui` reads `email_address`, `phone_number`, `username`, `first_name` and `last_name` from the URL as before.

`@clerk/mosaic` does not export its `SignUp` yet, so nothing changes for its users either.
