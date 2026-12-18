---
'@clerk/mosaic': patch
---

In virtual routing, `<SignUp />` and the sign-in flow keep the clicked button pending until the next card is on screen. Before, the button went back to idle while its card was still leaving.
