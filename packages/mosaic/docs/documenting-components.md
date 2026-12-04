# Documenting components (Swingset)

Read this when adding or changing a Swingset story (`packages/swingset/src/stories/*.stories.tsx`) or MDX page (`*.mdx`). Story/MDX parity and named imports from `@clerk/mosaic/*` are enforced by `oxlint` and `packages/swingset/scripts/check-swingset.mjs`.

## Archetypes & required headings

- **A · simple component** (single styled component with `meta.styles` variants): `Playground` → `Props` → `Usage`. Export `__source` via `export { default as __source } from './<name>.stories?raw'`.
- **A · compound component** (multiple parts, omit `meta.styles`): `Example` → `Usage` → `Parts` → `Styling`. Export `__source`. If a `Primitives` page shares the title, name files `*.component.stories.tsx` / `*.component.mdx`.
- **B · primitive / hook / style**: `Example` → `Usage` → `Parts` → `Props` → `Styling`.
- **C · feature / flow**: `Example` → `Usage` → `Steps` (mark unbuilt planned steps with a red-bordered placeholder box).

## Rules

- Export every story as `export function Name()`, set `meta.group` and `meta.source` (unless `status === 'todo'`), and wire the story into `packages/swingset/src/lib/registry.ts` and `DocsViewer.tsx` (`docModules`).
- Every `## Props` table uses columns `Prop | Type | Default | Description`.
- Keep prose to one short present-tense intro describing the API as-is (no rationale, history, or restating prop names already in the table).
