---
'@clerk/mosaic': patch
---

When an instance verifies email addresses by link, the link in the email now opens the page the `UserProfile` was on, in any routing mode and in the profile modal. Before, it opened the instance's hosted profile URL. Opening the link shows whether the address was verified, the link expired or was invalid, or it was opened on another device, in place of the profile. This also works when nobody is signed in. The link's parameters are then removed from the URL, so a reload or the next time the profile opens shows the profile.
