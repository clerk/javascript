---
'@clerk/mosaic': minor
---

**Breaking:** `Card.Footer` changes two defaults. `Text` inside it is now `foreground-secondary` as well as `xs`, and a `Button` with `variant='link'` no longer takes `fullWidth` from a surrounding default, such as `Card.Footer` or `Card.Actions`. A footer prompt like "Already have an account? Sign in" no longer needs `color` or `fullWidth={false}`.

| Before                                                                   | After                                                   |
| ------------------------------------------------------------------------ | ------------------------------------------------------- |
| `Text` in `Card.Footer` is `foreground`                                  | `foreground-secondary`; pass `color` to override        |
| `Button variant='link'` in `Card.Footer` or `Card.Actions` fills the row | Inline at its own width; pass `fullWidth` to stretch it |

Find usages with `git grep -n -e "Card.Footer" -e "Card.Actions"`.
