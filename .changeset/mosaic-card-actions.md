---
'@clerk/mosaic': minor
---

Add `Card.Actions` for a card's buttons, with `layout` set to `column`, `row` or `row-end`.

Add `density='relaxed'` to `Card.Root` for a card that fills the page, like sign-in. It adds space around the parts, centers the header and footer, and makes the inputs and buttons inside `lg`.

Add `align` to `Field.Description`.

Add `size='sm'` and `groupSize` to `Otp`. `groupSize` splits the slots into groups, like a device code.

Export `InputContext`, which sets the default `size` and `variant` of the inputs inside it.

**Breaking:** `Link` without a `size` now takes the size of the text around it, instead of `md`. Pass `size='md'` to keep the old size.
