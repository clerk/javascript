---
"@clerk/mosaic": minor
---

**Breaking:** Table keyboard navigation and tree-row expansion now follow `DirectionProvider`, defaulting to left-to-right without a provider. DOM `dir` attributes and CSS `direction` no longer select the keyboard direction.

| Before | After |
| --- | --- |
| A table inherits `dir="rtl"` or CSS `direction: rtl` | Wrap the table with `<DirectionProvider direction="rtl">`, or use `<MosaicProvider direction="rtl">` |

Find affected tables with `git grep -n -E 'Table\.Root|dir=.*rtl|direction:.*rtl'` and check whether their reading direction comes from a provider.
