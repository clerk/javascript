---
'@clerk/mosaic': minor
---

Add `Field.Details` for fields that show only while a checkbox, switch or radio is checked. Place it last in the control's `Field.Content`. It opens and closes with the control whether or not the control is controlled, animates, and lines up under the label. Screen readers announce it as a group named by the control's label. Its fields are not rendered while it is closed, so they are not submitted.
