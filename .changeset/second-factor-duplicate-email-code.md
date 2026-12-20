---
'@clerk/ui': patch
---

Fix `<SignIn />` sending a duplicate verification code on the second-factor step. When the transition to the second factor already prepared a code, the second-factor screen no longer prepares it again on mount, so the first code stays valid. A new code is still sent when the user clicks "Resend code" or switches to another method.
