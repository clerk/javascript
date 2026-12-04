# Skeletons

Read this when adding or changing a loading skeleton (`*.skeleton.tsx`).

## Rules

- Keep skeletons in a dedicated `*.skeleton.tsx` file; views stay free of skeleton markup (except `<Skeleton show={...}>` when gating mounted content).
- Only fetched content becomes bones — static headings, titles, and chrome stay real text.
- Never use a skeleton as an empty state (`EmptyState`). `fallback` is for Clerk initial load; section data loading uses its skeleton.
- Hold no enabled interactive controls in a skeleton, announce loading with a `[role="status"]` region, and match the loaded view's height so layout does not jump.
- Match placeholder row counts (`min(pageSize, total - offset)` when total is known; 2–3 rows otherwise) and reserve row-action space with `visible={false}`.
