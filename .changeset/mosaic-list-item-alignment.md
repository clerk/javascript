---
'@clerk/mosaic': patch
---

Make `Combobox`, `PhoneInput`, `Select` and `Menu` items look and line up the same. Every item now uses a 20px media column with an 8px gap before the text, normal font weight, the same hover and active background, and primary text color. Combobox and phone input country items move their text right to match, and Combobox and Select items lose their medium font weight. The flag in the `PhoneInput` country trigger moves 2px right to stay lined up with the flags in its list. Menu items without media now start their text at the same edge as Select and Combobox items.
