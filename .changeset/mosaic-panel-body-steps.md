---
'@clerk/mosaic': minor
---

**Breaking:** A `Panel.Root` inside a `Profile.ContentPanel` now needs a `Panel.Body` around its title and content. The body is the page's scrolling area. Without one, a development warning tells you to add it.

```tsx
<Panel.Root>
  <Panel.Body>
    <Panel.Title>Account</Panel.Title>
    …
  </Panel.Body>
</Panel.Root>
```

`Panel` adds these parts, which also work outside a `Profile`:

| Part | Use |
| --- | --- |
| `Panel.Body` | The page content. In a profile it scrolls. |
| `Panel.Footer` | Actions after the body. In a profile it stays pinned below the scrolling body. |
| `Panel.Steps`, `Panel.Step` | Swap between a page and its sub-pages in place, and focus the new title. |
| `back` on `Panel.Root` | A back button above `Panel.Title`, read as "Back to {label}". |

These replace `Profile.Footer`, `Profile.SubPage`, and the `label`, `subPage`, `onSubPageChange` and `subPageDirection` props of `Profile.ContentPanel`.
