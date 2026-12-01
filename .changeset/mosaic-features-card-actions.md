---
'@clerk/mosaic': minor
---

**Breaking:** Prebuilt components now render their buttons in `Card.Actions` instead of `Card.Footer`, so the button row's styling hook changed. `Card.Footer` now holds only text and links below the buttons.

| Before                                    | After                                   |
| ----------------------------------------- | --------------------------------------- |
| `.cl-card-footer` around a card's buttons | `.cl-card-actions` (with `data-layout`) |

The invite-members dialog's Cancel and Send invites buttons now sit at the end of the row at their own width, instead of filling it, and the email hint now shows below the field instead of beside its label. On `OAuthConsent`, the redirect notice moved below the Deny and Allow buttons, into the footer above "Signed in as". `Waitlist` now centers its header. `Card.Title` and `Heading` no longer show the browser's focus outline when a flow moves focus to them, such as the `Waitlist` success title.

Find affected styles with `git grep -n "cl-card-footer"`.
