---
'@clerk/ui': patch
---

Fix the phone number field moving the caret to the end while formatting. Correcting a digit in the middle of a number now edits that digit instead of appending the replacement to the end, which could submit a different number than the one the user meant to enter.
