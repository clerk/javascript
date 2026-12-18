---
'@clerk/nextjs': patch
---

Remove dead keyless mode runtime files (`keyless-node.ts`, `keyless-provider.tsx`, `keyless-actions.ts`, `keyless-log-cache.ts`, `keyless.ts`) and the `canUseKeyless` / `KEYLESS_DISABLED` flags left behind after keyless bootstrapping was removed.
