---
'@clerk/clerk-js': patch
'@clerk/react': patch
'@clerk/shared': patch
---

Correct the Safari ITP documentation link in the `setActive()` warning. Update the `setActive()`, `finalize()`, and `<HandleSSOCallback />` docs to use `clerk.navigate()` when `decorateUrl()` returns an absolute URL.
