---
'@clerk/mosaic': minor
---

Add `modePriority` to the combined `Switcher`. With `modePriority='user'` and an organization active, the switcher leads with the account: the trigger shows the account's avatar badged with the organization's and names the account over the organization, and the popup header shows the account with the organization's avatar beside its name. The default, `'organization'`, still leads with the organization.

With `showTriggerLabel={false}` the trigger's avatar keeps its badge under either priority. Before, the organization's avatar stood alone, without the account's.

The popup header leading with an organization now shows the account's avatar beside the organization's name, in `.cl-switcher-header-title-badge`, instead of as a badge on the organization's avatar.

The trigger's second line is themed through `.cl-switcher-trigger-content` and `.cl-switcher-trigger-description`, and the header's organization mark through `.cl-switcher-header-title-badge`. `Switcher.Trigger` takes a `description`, `Switcher.Header` a `titleBadge`, and `Switcher.BadgedAvatar` a `shape`.
