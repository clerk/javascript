---
'@clerk/mosaic': minor
---

Add `experimental.newCreateOrganization` and `experimental.newInviteMembers` to `MosaicProvider`. With them, `Switcher` and `OrganizationSwitcher` open Mosaic's own create organization and invite members modals instead of Clerk's. Each modal stays open while its request is in flight, and closes when the user signs out. The invite members modal also closes when the user loses permission to invite in the active organization.
