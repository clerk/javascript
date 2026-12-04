---
'@clerk/mosaic': minor
---

**Breaking:** With an organization active, the combined `Switcher` now shows the account first and the organization second.

- The trigger shows the account's avatar badged with the organization's, and names the account with the organization on a second line. Before, it showed the organization's avatar badged with the account's, and named the organization alone. With `showTriggerLabel={false}` it shows that badged avatar alone on a round trigger padded to 3rem, so the focus ring clears the badge. Before, it showed the organization's avatar on a 2rem trigger. `triggerVariant='condensed'` still shows the organization's avatar and name alone.
- The popup header shows the account's avatar and name, with the organization's avatar beside the name. Before, it showed the organization's avatar and name. When the account has no name, its identifier is the title and is no longer repeated underneath.

`Switcher.BadgedAvatar` draws a person's round avatar with an organization's square avatar in its corner, so its props swap meaning:

| Prop               | Before                    | After                     |
| ------------------ | ------------------------- | ------------------------- |
| `name`, `imageUrl` | The organization (square) | The person (circle)       |
| `badge`            | The person (circle)       | The organization (square) |

Find usages with `git grep -n 'Switcher.BadgedAvatar'` and swap what each one passes. Theme CSS that matches `data-shape` on the avatars inside `.cl-switcher-avatar` or `.cl-switcher-avatar-badge` needs the two shapes swapped. The popup header no longer renders `.cl-switcher-avatar`; style its avatar through `.cl-switcher-header .cl-avatar`.

`Switcher.Trigger` takes a `description` for the second line, themed through `.cl-switcher-trigger-content` and `.cl-switcher-trigger-description`. `Switcher.Header` takes a `titleBadge` for the mark beside its title, themed through `.cl-switcher-header-title-badge`.
