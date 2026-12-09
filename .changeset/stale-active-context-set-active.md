---
'@clerk/clerk-js': patch
---

Fix an issue where completing a sign-in or sign-up in a page without focus could send the user back to the sign-in page. It happened when the browser still held the context of an earlier session that had ended without a sign-out in that tab.
