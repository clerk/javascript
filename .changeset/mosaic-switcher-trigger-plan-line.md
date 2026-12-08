---
'@clerk/mosaic': minor
---

**Breaking:** The full `Switcher` trigger shows the plan as text beneath the name instead of as a badge beside it. With `modePriority='user'` it follows the organization's name, as in `Acme · Pro`. The condensed trigger, `UserButton` and `OrganizationSwitcher` keep the badge.

| Before                                                   | After                                                       |
| -------------------------------------------------------- | ----------------------------------------------------------- |
| `.cl-switcher-trigger [data-badge-id]` on a full trigger | `.cl-switcher-trigger-description`                          |
| `<Switcher />` with the plan as a badge                  | `<Switcher triggerVariant='condensed' />` to keep the badge |

Find usages with `git grep -n -E 'cl-switcher-trigger.*(data-badge-id|cl-badge)'`.
