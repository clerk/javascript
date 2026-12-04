# Agent docs (`*.doc.ts`)

Read this when adding or changing a `*.doc.ts` file or `src/docs-schema.ts`. Type-only imports, `satisfies ComponentDoc<...>` / `HookDoc<...>`, slot prefixes, prop `type` hygiene, subpath exports, and `'use client'` boundaries are enforced by `oxlint`, `architecture.test.ts`, `check-docs-exports.mjs`, and `check-bundle.mjs`.

## Rules

- Write `useFor` as the concrete needs an agent searches for (e.g. `"a confirm step before an action"`). Keep prop `doc` to one line and link owning guides in `practices` instead of duplicating rules.
- Preserve source generic parameter names (`Item`, `Value`, `Payload`) in prop `type` strings.
- Format `examples[].code` as a column-0 template literal starting on the line after the opening backtick.
- For interactive docs previews, set `playground: { part, defaults }` (writing union members explicitly so controls generate) and register any `{ __element }` parts in `packages/mosaic-docs/src/examples/playgrounds.tsx`.
- When publishing a new subpath unit, add `./<kind>/<slug>` to `package.json` `exports` and `tsdown.config.mts`, keep `index.ts` directive-free, and list intentionally unpublished units in `scripts/check-docs-exports.mjs`. Published glyphs (`src/icons/glyphs/*.tsx`) start with `'use client'`; `src/icons/glyph.tsx` does not.
