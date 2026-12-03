---
'@clerk/mosaic': minor
---

**Breaking:** `SignIn`, `SignUp` and the verification method picker now render their buttons in `Card.Actions` and their "Don't have an account?", "Already have an account?" and "Get help" lines in `Card.Footer`, like the rest of the prebuilt components.

| Before                                                     | After                                   |
| ---------------------------------------------------------- | --------------------------------------- |
| `.cl-card-footer` around a sign-in or sign-up step's buttons | `.cl-card-actions` (with `data-layout`) |
| `.cl-card-content` around the sign-in, sign-up and help prompts | `.cl-card-footer`                       |

The prompts now sit below the step's buttons instead of above them. The "Back", "Can't use SSO?" and "Use another method" links on the wallet, enterprise connection, enterprise SSO and alternative method steps are now ghost buttons in `Card.Actions`.

Find affected styles with `git grep -n -e "cl-card-footer" -e "cl-card-content"`.
