---
'@clerk/mosaic': patch
---

Fix the switcher trigger badge not updating when the `triggerBadge` callback changes. A new callback now requests the badge again, and the previous badge stays visible until the new one resolves. Wrap the callback in `useCallback` to avoid a request on every render.
