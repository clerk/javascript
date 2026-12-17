---
'@clerk/mosaic': patch
---

Fix opening one modal from inside another. Content inside a modal, such as a `<Switcher>` on a custom page in the Profile modal, can now open the Organization profile, User profile, Create organization and Invite members modals instead of throwing `The "organizationProfile" modal must be used within a <MosaicProvider> that renders it`.
