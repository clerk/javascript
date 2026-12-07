---
'@clerk/mosaic': minor
---

The verification code field shakes once when a code is rejected, the same shake as a repeated toast, and one focus ring glides between the boxes as you type. While a code is being checked, the boxes dim only if the check takes longer than a moment, so a quick check no longer flashes. A clicked digit no longer shows the browser's selection highlight. Both motions are skipped under reduced motion. Style the ring through `.cl-otp-ring`, and set `--cl-otp-ring-duration` to change how long it glides, or `0s` to turn the glide off. On right-to-left pages the code stays left to right, so the first character is in the leftmost box and `ArrowRight` moves forward.

`Otp.Root`'s `onComplete` now fires only when the user's typing or pasting fills the code, or when a full code is pasted again so a rejected code can be retried. Setting a controlled `value` to a full code no longer calls it.
