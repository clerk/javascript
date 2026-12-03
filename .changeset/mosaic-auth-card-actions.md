---
'@clerk/mosaic': minor
---

**Breaking:** `SignIn`, `SignUp` and the verification method picker now render their buttons in `Card.Actions` and their "Don't have an account?", "Already have an account?", "Get help" and email link "Didn't receive a link?" lines in `Card.Footer`, like the rest of the prebuilt components.

| Before                                                          | After                                   |
| --------------------------------------------------------------- | --------------------------------------- |
| `.cl-card-footer` around a sign-in or sign-up step's buttons    | `.cl-card-actions` (with `data-layout`) |
| `.cl-card-content` around the sign-in, sign-up and help prompts | `.cl-card-footer`                       |

The prompts now sit below the step's buttons instead of above them. The "Can't use SSO?" link on the enterprise SSO and enterprise connection steps moved to `Card.Footer` too. The "Back" links on the wallet and alternative method steps are now ghost buttons in `Card.Actions`. A step with two buttons, including the verification steps reverification shares, stacks them, with the primary button on top and the secondary, such as "Use another method", below it.

The "Use another method" step lists its methods as the method picker's `.cl-item` rows instead of provider buttons. The method picker centers its "Get help" line in a start-aligned card like reverification's.

The code step hides its "Verification code" label visually, keeping it for screen readers, and aligns the resend line and error with the code boxes, centered in a centered card.

The new-device and SSO bypass warnings on the code and email link steps moved from a `Banner` in `.cl-card-content` to a `.cl-card-banner` under the header, above the error banner.

The sign-in start step's passkey action is a provider button with the passkey icon, on its own row below the social buttons, in place of the "Use passkey instead" link under the form. `signIn.start.usePasskey` now reads "Continue with a passkey".

`SignIn` and `SignUp` render a relaxed `Card.Root` (`data-density="relaxed"`), so their inputs, provider buttons and action buttons are `lg`, the title is larger and the card's parts are spaced wider.

`SignInView` and `SignUpView` take `applicationLogo` in place of `applicationLogoUrl`. Pass `applicationLogo(displayConfig)` from `@clerk/mosaic/blocks/application-logo`. Every step renders it with the `ApplicationLogo` block, so the logo links to the application's home URL and uses the `.cl-application-logo` styling hook.

Find affected styles with `git grep -n -e "cl-card-footer" -e "cl-card-content"`.
