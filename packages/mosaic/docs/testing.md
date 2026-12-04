# Testing

Read this when writing, moving, or reviewing tests in `packages/mosaic`. Test placement and `vi.mock` bans on `*.feature.test.tsx` are enforced by `oxlint` and `architecture.test.ts`.

## Philosophy

- **Test what the user sees, once, at the owning boundary.** Drive features from fake FAPI in (`src/__tests__/feature/`) to rendered screen out. Drop to unit tests only for pure logic, state machines, or isolated hooks/primitives.
- **Golden Rule of Assertions**: Assert user-visible roles, text, focus, and accessible states rather than internal state or mock calls.

## Non-obvious gotchas

- Call `serveFapi(...)` before `renderWithClerk(...)`.
- `setActive` requires a focused window in browser tests.
- In `clerk-js`, HTTP 400 vs 422 diverge between touch/token refreshes and form field errors; use a pending `navigate` promise to observe transient states when `getToken` resolves from touch tokens.
- Live regions (`role="alert"`) stay mounted — assert `toHaveTextContent(...)`, not `toBeInTheDocument()`.
- Exit transitions keep elements mounted while animating — assert disappearance with `await waitFor(() => expect(...).toBeNull())`.
- Visual snapshots (`*.visual.test.tsx`) must be generated/compared inside Docker (`scripts/test-visual.sh`); `test:visual:update` restores unrelated git index entries if interrupted.
