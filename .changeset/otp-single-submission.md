---
'@clerk/ui': patch
---

Fix verification code inputs submitting several codes at once when the input changes while a code is being verified, which could lock users out with "Too many failed attempts". This happened on iOS 26 when autofilling an SMS code with an external keyboard connected. A code entered while another is being verified now waits, and is submitted only if the first one fails.
