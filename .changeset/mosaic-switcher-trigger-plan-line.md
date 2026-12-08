---
'@clerk/mosaic': minor
---

**Breaking:** The full `Switcher` trigger has a second line beneath the name, and the plan moves onto it as text instead of sitting beside the name as a badge. Leading with the organization, the line reads the account's name and then the plan, as in `Alice Smith · Pro`. With `modePriority='user'` it reads the organization and then its plan, as in `Acme · Pro`. The condensed trigger, `UserButton` and `OrganizationSwitcher` keep the badge and show no second line.

| Before                                                   | After                                                       |
| -------------------------------------------------------- | ----------------------------------------------------------- |
| `.cl-switcher-trigger [data-badge-id]` on a full trigger | `.cl-switcher-trigger-description`                          |
| `<Switcher />` with the plan as a badge                  | `<Switcher triggerVariant='condensed' />` to keep the badge |

Find usages with `git grep -n -E 'cl-switcher-trigger.*(data-badge-id|cl-badge)'`.
