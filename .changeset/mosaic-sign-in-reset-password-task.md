---
'@clerk/mosaic': patch
---

`<TaskResetPassword />` keeps its card on screen, with Sign out pending, until signing out takes the user to the next page. Before, the card emptied before the page changed. The form is disabled while signing out, and Sign out stays available while the card asks the user to verify their identity.
