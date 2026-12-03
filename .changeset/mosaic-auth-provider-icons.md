---
'@clerk/mosaic': minor
---

`SignIn`, `SignUp` and the wallet and enterprise connection steps draw a monochrome provider logo, such as GitHub's, Apple's or X's, in the button's text color, so it shows in light and dark themes. Set `monochromeIcon: true` on the `AuthProvider`, from `isMonochromeProvider(providerId(id))`.

Provider buttons and the user profile's account and wallet rows draw their logos with one `ProviderIcon` block, so the sign-in logos now carry the `.cl-provider-icon` class and `data-provider` attribute the user profile's already had.
