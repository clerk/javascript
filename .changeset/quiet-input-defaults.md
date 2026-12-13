---
'@clerk/mosaic': minor
---

**Breaking:** `InputGroup.Root` now sets input defaults from its own `size` prop, defaulting to `md`. It no longer inherits size from an outer `InputContext`, so nested groups reset their inputs instead of carrying outer defaults through.

| Before | After |
| --- | --- |
| `InputContext` supplies the group's size | Set `size` on `InputGroup.Root` explicitly |

Find affected usage with `rg 'InputContext|InputGroup.Root'`.
