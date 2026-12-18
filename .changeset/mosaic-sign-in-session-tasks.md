---
'@clerk/mosaic': patch
---

`<TaskChooseOrganization />` keeps its card on screen, with the clicked control pending, until choosing or creating an organization, or signing out, takes the user to the next page. Before, the card emptied before the page changed, and submitting the create form again while the page was leaving could create a second organization.
