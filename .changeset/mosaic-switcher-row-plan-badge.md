---
'@clerk/mosaic': minor
---

Show the active organization's plan in the `Switcher` popup, as a badge beside its name in the organization list. It is the same plan the trigger shows, so a `triggerBadge` function now also runs when `showTriggerLabel` is `false`, and `triggerBadge={false}` turns the plan off in both places.
