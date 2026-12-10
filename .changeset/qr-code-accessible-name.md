---
'@clerk/ui': patch
'@clerk/localizations': patch
'@clerk/shared': patch
---

Give the authenticator app QR code an accessible name, so screen readers announce it and axe's `svg-img-alt` check passes. The label can be localized with `userProfile.mfaTOTPPage.authenticatorApp.qrCodeLabel` and `taskSetupMfa.totpCode.addAuthenticatorApp.qrCodeLabel`.
