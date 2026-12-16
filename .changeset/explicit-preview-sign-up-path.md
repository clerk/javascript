---
'@clerk/nextjs': minor
---

**Breaking (preview):** `<SignUp />` from `@clerk/nextjs/preview` no longer works out its route from the current URL, so `path` is now required with path routing. `<SignUp />` from `@clerk/nextjs` is unchanged.

If you are using the preview component and it's mounted on `/sign-up`:

| Before       | After                       |
| ------------ | --------------------------- |
| `<SignUp />` | `<SignUp path='/sign-up' />` |

Find files to check with `git grep -n '@clerk/nextjs/preview'`.
