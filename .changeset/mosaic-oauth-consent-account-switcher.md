---
'@clerk/mosaic': minor
---

Add an account switcher to `OAuthConsent` for apps that allow multiple sessions. The footer names the signed-in account and opens a menu of the other signed-in accounts and an option to add one. Switching keeps the consent card in place while the new account's consent details load, then asks on behalf of that account. Single-session apps keep the plain "Signed in as" line.
