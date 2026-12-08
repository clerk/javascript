---
'@clerk/mosaic': patch
---

Fix toasts rendering underneath open dialogs. Toasts now appear above dialogs and their backdrops, so a toast shown from inside the `UserProfile` or `OrganizationProfile` overlay, such as "Invitation sent", is visible instead of hidden behind it.
