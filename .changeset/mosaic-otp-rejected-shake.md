---
'@clerk/mosaic': minor
---

The verification code field shakes once when a code is rejected, the same shake as a repeated toast, and one focus ring glides between the boxes, keeping pace when a key is held. Editing a digit of a full code submits it again, and Backspace on a filled box clears it in place instead of moving back. While a code is being checked, the boxes dim only if the check takes longer than a moment, so a quick check no longer flashes. A clicked digit no longer shows the browser's selection highlight. Both motions are skipped under reduced motion.
