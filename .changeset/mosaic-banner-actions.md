---
'@clerk/mosaic': minor
---

Add `Banner.Content` and `Banner.Actions`. Actions sit to the right of the content while there is room and wrap under it when there is not. Buttons inside default to `size='xs'`, `variant='outline'` and `color='neutral'`, 4px apart.

**Breaking:** `Banner.Root` no longer stacks its children. Wrap a label and description in `Banner.Content`, or they sit side by side. A banner with only a label is unchanged. A banner with actions also needs `Banner.Content`, even around a lone label, so the actions sit at the end. The `.cl-banner-content` class moves from the wrapper `Banner.Root` rendered to the new `Banner.Content` part; the wrapper is now `.cl-banner-body`.

| Before                                                 | After                                                                                     |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `<Banner.Root><Banner.Label/><Banner.Description/></Banner.Root>` | `<Banner.Root><Banner.Content><Banner.Label/><Banner.Description/></Banner.Content></Banner.Root>` |
| `.cl-banner-root > .cl-banner-content` (wrapper)       | `.cl-banner-root > .cl-banner-body`                                                       |

Find usages with `git grep -n -A2 'Banner.Label' | grep Banner.Description` and `git grep -n cl-banner-content`.
