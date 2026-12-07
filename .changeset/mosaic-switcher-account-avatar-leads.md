---
'@clerk/mosaic': minor
---

Add `modePriority` to the combined `Switcher`. With `modePriority='user'` and an organization active, the switcher leads with the account: the trigger shows the account's avatar badged with the organization's and names the account over the organization, and the popup header shows the account with the organization's avatar beside its name. The default, `'organization'`, is unchanged.

The trigger's second line is themed through `.cl-switcher-trigger-content` and `.cl-switcher-trigger-description`, and the header's organization mark through `.cl-switcher-header-title-badge`. `Switcher.Trigger` takes a `description`, `Switcher.Header` a `titleBadge`, and `Switcher.BadgedAvatar` a `shape`.

A `Switcher.Trigger` with no `name` now leaves the focus ring to its avatar: set `focusRing` on `Switcher.Avatar` or `Switcher.BadgedAvatar` when composing one yourself.
