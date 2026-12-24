---
'@clerk/astro': patch
---

Allow unrelated Astro client islands to hydrate while Clerk is still loading or if its startup fails. Keep Clerk loading controls in their loading state until Clerk has actually loaded.
