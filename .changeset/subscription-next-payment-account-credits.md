---
'@clerk/ui': patch
---

Fix "Next payment amount" in the subscription details drawer and the Billing Overview ignoring account credits. Both now show the amount actually due after the account credit balance is applied, instead of the plan's full price.
