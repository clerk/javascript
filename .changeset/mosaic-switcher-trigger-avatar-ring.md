---
'@clerk/mosaic': minor
---

**Breaking:** A `Switcher.Trigger` with no `name` no longer draws its own focus ring. Its avatar draws it instead, so set `focusRing` on the avatar when composing one yourself. `UserButton`, `OrganizationSwitcher` and `Switcher` already do.

| Before                                                      | After                                                                 |
| ----------------------------------------------------------- | --------------------------------------------------------------------- |
| `<Switcher.Trigger avatar={<Switcher.Avatar … />} />`       | `<Switcher.Trigger avatar={<Switcher.Avatar … focusRing />} />`       |
| `<Switcher.Trigger avatar={<Switcher.BadgedAvatar … />} />` | `<Switcher.Trigger avatar={<Switcher.BadgedAvatar … focusRing />} />` |

Find usages with `git grep -n 'Switcher.Trigger'` and check each one that passes no `name`.
