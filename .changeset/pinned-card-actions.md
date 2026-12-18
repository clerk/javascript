---
'@clerk/mosaic': minor
---

**Breaking:** `Card.Actions` now shows a divider by default on the outer card in a fixed-height dialog. To keep the previous appearance, set `showDivider={false}`.

| Before | After |
| --- | --- |
| `<Card.Actions>` | `<Card.Actions showDivider={false}>` |

Find affected cards with `git grep -n '<Card.Actions'` and check for a surrounding `Dialog.Popup` with a `height` prop.
