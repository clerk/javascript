---
'@clerk/mosaic': minor
---

`ActionBar.Action` now takes `isPending`, `pendingLabel` and `spinDelay`, the same props as `SubmitButton`. A pending action shows a spinner, ignores presses, is announced as busy and keeps its place in the bar's arrow-key navigation. It still defaults to `type="button"`.

`ActionBar.Dismiss` now defaults to `color="neutral"` instead of the primary color. Pass `color` to change it.

`ActionBar.Root` is now positioned against the viewport, so a portal container that hides its overflow, such as a narrow navigation drawer, no longer cuts the bar off.
