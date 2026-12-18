---
'@clerk/mosaic': minor
---

**Breaking:** Rename the `triggerBadge` prop of `Switcher` and `OrganizationSwitcher` to `plan`, and move the plan it supplies from the trigger to the menu. The menu shows the plan as a badge beside the active organization's name in the organization list, and the trigger no longer shows it. `UserButton`, whose menu has no organization list, no longer takes the prop. Values are unchanged; TypeScript flags the old name.

| Before                           | After     |
| -------------------------------- | --------- |
| `triggerBadge`                   | `plan`    |
| `triggerBadge` on `<UserButton>` | Remove it |

Find usages with `git grep -n triggerBadge`.
