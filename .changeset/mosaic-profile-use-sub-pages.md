---
'@clerk/mosaic': minor
---

Add `Profile.useSubPages()`, which returns the open sub-page of the surrounding `Profile.ContentPanel` and a way to open another. Content inside a page can now open its own `Profile.SubPage` without the page passing `subPage` and `onSubPageChange` down to it.
