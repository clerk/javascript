---
'@clerk/upgrade': patch
---

`--dry-run` reports how many files would change and `--skip-codemods` no longer reports skipped transformations as applied. The CLI exits with a failure when a codemod reports file errors.
