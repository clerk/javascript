---
'@clerk/mosaic': minor
---

**Breaking:** Remove the Print button from the `TaskSetupMfa` backup codes screen, along with its two localization keys. A catalog that still sets either key no longer type-checks; delete the key.

| Before                                       | After   |
| -------------------------------------------- | ------- |
| `taskSetupMfa.success.print`                 | Removed |
| `taskSetupMfa.success.printTitle`            | Removed |

Find usages with `git grep -nE "success\.print|[^[:alnum:]_]print(Title)?:"`.

The `TaskSetupMfa` card also renders at default density with centered headers, so its inputs and buttons use the standard size and `Card.Actions` lay out in a row. The backup codes screen explains the codes in its description, shows them in the primary text color, and offers full-width Download and Copy buttons.
