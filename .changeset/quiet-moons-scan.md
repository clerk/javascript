---
"@clerk/upgrade": patch
---

Skip likely binary build artifacts when scanning for breaking changes, avoiding unnecessary file reads and false matches. Show the relative path of the file being scanned to help locate slow scans.
