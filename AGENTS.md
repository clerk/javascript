# AGENTS.md

Clerk's JavaScript SDK and library monorepo.

## Rules

- **Runtime backwards compatibility (`packages/clerk-js`, `packages/ui`)**: Non-major releases push to apps pinned on older framework SDKs. Never remove, rename, or alter runtime behavior (including event names, error shapes, or option semantics) that older SDKs rely on.
- **Core Clerk contract**: Treat the public API of `packages/clerk-js/src/core/clerk.ts` as frozen outside coordinated major releases. Use `__internal_`, `__experimental_`, or `/experimental` subpaths for unstable APIs.
- **Code comments**: Unless explicitly instructed by the user, do not write code comments. Only edit existing comments invalidated by your change. When public-export JSDoc is required, call out its content to the user for review.
- **Changesets**: Write `.changeset/<name>.md` directly (`pnpm changeset` is interactive). List only packages whose own source changed (never dependents or private packages). Describe the consumer-facing change rather than diff mechanics; use an empty changeset (`---\n---`) when there is no user-facing impact. Amend an existing branch changeset for the same logical change instead of adding a duplicate file.
- **Bundlewatch**: Never silently raise `bundlewatch.config.json` limits. Investigate unexpected growth, call out any bump in the PR description, and confirm with the user before committing any >10 KB increase.
- **Reuse before inventing**: Search the package for existing helpers, hooks, or patterns before introducing a new cross-cutting pattern. If none fits, stop and ask the user with what you checked and what you propose.
- **PR descriptions**: Follow `.github/PULL_REQUEST_TEMPLATE.md` and add no extra sections (never add a "Testing", "Test plan", or "How to test" section). Describe the change, not the work done on it.
- **Testing filter quirk**: Pass single-file test filters without `--` (`pnpm --filter @clerk/shared test path/to/file.test.ts`); target `test:node` or `test:edge-runtime` for `@clerk/backend`.

## Package guides

- `packages/mosaic`: read `packages/mosaic/AGENTS.md` before editing files there.
- `packages/expo` / `packages/expo-native-components`: read `packages/expo/AGENTS.md` for simulator/emulator verification requirements.
