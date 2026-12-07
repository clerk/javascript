---
'@clerk/mosaic': minor
---

Add the `Filter` component at `@clerk/mosaic/components/filter`, for building filter conditions above a table or list. `Filter.Root` holds the applied conditions as plain data (`{ id, field, operator, value }`), and `Filter.Add`, `Filter.Bar` and the chip parts compose into a toolbar where each condition's operator and value can be edited in place. Fields can be options, text, numbers, dates or booleans. `Filter.matches` filters rows on the client, and `Filter.useFilter` and `Filter.useFilterChip` support custom parts.
