---
'@clerk/mosaic': minor
---

**Breaking:** `ActionBar.Dismiss` now defaults to the neutral color. Pass `color='primary'` to keep the previous look.

| Prop                                | Before      | After       |
| ----------------------------------- | ----------- | ----------- |
| `ActionBar.Dismiss` `color` default | `'primary'` | `'neutral'` |

Find usages with `git grep -n 'ActionBar.Dismiss'`.

`ActionBar.Action` now takes `isPending`, `pendingLabel` and `spinDelay`, the same props as `SubmitButton`. A pending action shows a spinner, ignores presses, is announced as busy and keeps its place in the bar's arrow-key navigation. It still defaults to `type="button"`.

`ActionBar.Root` is now positioned against the viewport, so a portal container that hides its overflow, such as a narrow navigation drawer, no longer cuts the bar off. An ancestor with a CSS `transform`, such as a drawer while it slides in, can still clip it.
