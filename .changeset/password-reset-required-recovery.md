---
'@clerk/shared': minor
'@clerk/localizations': minor
'@clerk/ui': minor
---

`<SignIn />` and the reverification modal now guide users to reset their password when a password attempt returns `password_reset_required`. Until now, these users saw the API's English error message on the password step. Users who can reset their password now see a "Password reset required" screen that offers "Reset your password" first, followed by their other sign-in methods. Users who can't reset it see a translated error on the password step instead. When the browser autofills the password on the first sign-in step, the user goes straight to that screen or to the password step.

Adds the localization keys `signIn.passwordResetRequired.title`, `reverification.passwordResetRequired.title`, `reverification.passwordResetRequired.subtitle__saveNewPassword` and `unstable__errors.password_reset_required`, with translations for every locale.
