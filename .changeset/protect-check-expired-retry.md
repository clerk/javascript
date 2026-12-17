---
'@clerk/localizations': minor
'@clerk/shared': minor
'@clerk/ui': minor
---

When a verification check fails during sign-in or sign-up, the card now shows a reference: the sign-in or sign-up id and the error code. Users can copy it and send it to support. It can be styled with the new `protectCheckReferenceBox`, `protectCheckReferenceLabel` and `protectCheckReference` appearance elements.

After a check that didn't complete in time, the button now says "Start over" and returns to the start of the flow, so the next attempt gets a new check. Before, "Try again" failed again with the same error. Invitation links keep their ticket when the flow starts over. With path routing, this doesn't apply to a sign-in that had already moved on to a later step, such as a second factor.

The new text can be changed with the `protectCheck.restartButton` and `protectCheck.referenceLabel` localization keys, under both `signIn` and `signUp`.
