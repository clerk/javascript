---
'@clerk/upgrade': patch
---

The Core 3 `<Show>` migration now checks `.vue` files by default in Vue and Nuxt apps. It updates components imported from Clerk packages. An explicit `--glob` still controls file selection.
