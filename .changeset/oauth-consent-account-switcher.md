---
'@clerk/localizations': minor
'@clerk/shared': minor
'@clerk/ui': minor
---

`<OAuthConsent />` now shows which account the user is signed in with in the card footer, and lets them switch to another signed-in account, or add one, before they allow or deny access. Switching is available only on instances that allow multiple sessions. You can change its text with the new `oauthConsent.accountSwitcher` localization keys.

When the switcher is shown, the subtitle reads "wants to access your {{applicationName}} account" (`oauthConsent.accountSwitcher.subtitle`), since the account appears in the footer. Instances that allow a single session keep the existing `oauthConsent.subtitle`, which names the account.
