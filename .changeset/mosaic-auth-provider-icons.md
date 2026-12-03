---
'@clerk/mosaic': minor
---

`SignIn`, `SignUp` and the wallet and enterprise connection steps draw a monochrome provider logo, such as GitHub's, Apple's or X's, in the button's text color, so it shows in light and dark themes. Set `monochromeIcon: true` on the `AuthProvider` with `isMonochromeProvider(providerId(strategy))`, both exported from `@clerk/mosaic/blocks/auth` with the `AuthProviderIcon` block that draws the logo.
