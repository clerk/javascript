# Headless primitives

Read this when writing or changing primitives under `src/primitives/`. `React.forwardRef`, zero-style boundaries, `useDirection()`, `<Freeze frozen={!open}>`, and subpath export rules are enforced by `oxlint`, `check-docs-exports.mjs`, and `check-bundle.mjs`.

## Rules

- **One styleable surface = one part.** Layout infrastructure (overlay, scroll lock, focus manager, portal) wraps a `useRender` call rather than fusing with it (e.g. `Backdrop` vs `Viewport` in `dialog`).
- **State attributes**: Use presence (`data-disabled` / `null`) for boolean flags; emit pairs (`data-open`/`data-closed`) only when consumers style the off-state.
- **Frozen exits**: Wrap exiting children in `<Freeze frozen={!open}>` (or hold a snapshot ref when children swap in place like `FlowStep`), keeping the animating container itself unfrozen so exit transitions run.
- **`mergeProps(internal, consumer)`**: Pass internal props first and consumer props second so consumer ARIA/attributes override while event handlers chain.
- **Positioners**: Pass `enabled: mounted` to `useFloating` and place `cssVars()` after `arrow()` in middleware.
- **Docs**: Document each primitive in `<name>.doc.ts` (never add a duplicate `README.md`).
