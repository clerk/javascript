---
'@clerk/mosaic': patch
---

Fix a closing `Menu` taking focus back when the pointer leaves one of its items during the exit animation. Focus now stays where an item's action moved it.
