---
'@clerk/mosaic': minor
---

**Breaking:** `InputGroup.Root` now takes size defaults from `InputGroupContext`, with explicit props taking priority. Relaxed cards continue to size groups as `lg`; otherwise groups default to `md`. It no longer inherits size from an outer `InputContext`, so nested groups reset their inputs instead of carrying outer defaults through.

| Before | After |
| --- | --- |
| `InputContext` supplies the group's size | Use `InputGroupContext` or set `size` on `InputGroup.Root` explicitly |

Find affected usage with `rg 'InputContext|InputGroup.Root'`.
