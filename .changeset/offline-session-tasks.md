---
'@clerk/mosaic': patch
---

`<TaskSetupMFA />` and `<TaskResetPassword />` tell the user to check their connection when they submit while offline, and they can try again. Before, `<TaskSetupMFA />` said two-step verification was on when it wasn't, and then Continue stayed pending. `<TaskResetPassword />` stayed pending after the user pressed Reset password.
