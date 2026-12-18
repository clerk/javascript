---
'@clerk/mosaic': patch
---

`<TaskSetupMFA />` keeps its card on screen, with the button pending, while Continue or Sign out takes the user to the next page. Before, Sign out emptied the card before the page changed. The card's other buttons are disabled while signing out.
