---
'@clerk/mosaic': minor
---

Reorder rows in a flat `Table` with `Table.DragHandle` and `onReorder` on `Table.Body`. Move one row or the selected rows by dragging, using the keyboard, or clicking or tapping twice. The row follows the pointer as neighboring rows make room. Apply the proposed order immediately with `onReorder={({ items }) => setItems(items)}`. Use the moved IDs and destination to save it separately.
