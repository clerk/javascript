---
'@clerk/mosaic': minor
---

`SignIn` and `SignUp`, which aren't exported yet, now use the shared card layout: buttons in `Card.Actions`, sign-in, sign-up and help prompts in `Card.Footer`, step warnings in `Card.Banner`, a relaxed card, and the logo from the `ApplicationLogo` block. Steps with two buttons stack them, and the start step's passkey action is a provider button.
