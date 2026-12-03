---
'@clerk/mosaic': minor
---

`SignIn` and `SignUp`, which aren't exported yet, now use the shared card layout: buttons in `Card.Actions`, sign-in, sign-up and help prompts in `Card.Footer`, step warnings in `Card.Banner`, a relaxed card, and one application logo above every step that stays in place while the steps change. Steps with two buttons stack them, the start step's passkey action is a provider button, and monochrome provider logos such as GitHub's take the button's text color, so they show in dark themes.
