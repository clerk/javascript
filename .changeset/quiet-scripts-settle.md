---
'@clerk/shared': patch
---

Fix an unhandled `failed_to_load_clerk_js` / `failed_to_load_clerk_ui` promise rejection that could be raised by the script loaders even when the returned promise had already resolved or was already handled. A script load failure is now reported as the `cause` of the readiness timeout error instead.
