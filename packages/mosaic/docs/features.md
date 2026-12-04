# Features

Read this when adding a Mosaic feature under `src/features/<feature>/`. Layer import boundaries and file placement are enforced by `oxlint` and `architecture.test.ts`.

## Rules

- Check `packages/ui/src/components/` first; if a legacy version exists, read [Migration](migration.md) before designing the feature.
- Pick one of two composition shapes:
  1. **Wrapper-composed** (connected component): `<feature>.tsx` calls the model hook, branches on `status` (`loading` → `fallback`, `hidden` → `null`, `ready` → controller + view).
  2. **View-owned controller**: a leaf panel/dialog takes plain effect callbacks as props and calls a controller hook internally.
- Name files `<feature>.<role>.ts(x)` (`model`, `controller`, `view`, `styles`, `messages`, `skeleton`, `types`) and omit `.tsx` when there is no JSX.
