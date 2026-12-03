---
'@clerk/mosaic': minor
---

`Card.Footer` now gives `Text` inside it the `foreground-secondary` color as well as the `xs` size, and a `Button` with `variant='link'` no longer takes `fullWidth` from a surrounding default, such as `Card.Footer` or `Card.Actions`. A footer prompt like "Already have an account? Sign in" no longer needs `color` or `fullWidth={false}`. Pass `fullWidth` on a link button to stretch it.
