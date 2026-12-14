---
'@clerk/mosaic': minor
---

**Breaking:** A `Switcher.Trigger` with no `name` no longer draws its own focus ring. Its avatar draws it instead, so set `focusRing` on the avatar when composing one yourself. `UserButton`, `OrganizationSwitcher` and `Switcher` already do.

| Before                                                      | After                                                                 |
| ----------------------------------------------------------- | --------------------------------------------------------------------- |
| `<Switcher.Trigger avatar={<Switcher.Avatar … />} />`       | `<Switcher.Trigger avatar={<Switcher.Avatar … focusRing />} />`       |
| `<Switcher.Trigger avatar={<Switcher.BadgedAvatar … />} />` | `<Switcher.Trigger avatar={<Switcher.BadgedAvatar … focusRing />} />` |

A custom `avatar` node takes no `focusRing`, so its trigger shows no focus indicator. Use `Switcher.Avatar`, or draw the node's own ring under `.cl-switcher-trigger:focus-visible`.

Find usages with `git grep -n '@clerk/mosaic/components/switcher'` and check each `Trigger` that passes no `name`.
