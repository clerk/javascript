# StyleX

Read this when writing or changing `*.styles.ts` or `*.stylex.ts`. File placement, `:hover` media/disabled/`:active` guards, reduced-motion, `xstyle`, and token scale rules are enforced by `oxlint`.

## Rules

- **Atom decomposition**: Split styles into `base`, variant maps, and small state atoms. Flatten multiplying axes (e.g. ``variants[`${tone}-${size}`]``) instead of plumbing extra CSS variables.
- **One `stylex.props(...)` call** per styled element, fused through `mergeStyleProps(themeProps('slot'), stylex.props(..., xstyle))` with consumer `xstyle` last. Never forward `xstyle` to child elements.
- **Internal vars use `--_cl-*`**; public tokens (`--cl-*`) belong in `src/tokens.stylex.ts`. Prefer `--_cl-*` when children read a parent's computed value; pass direct style props otherwise.
- **Nested radii**: Compute inner radius as `max(0px, calc(outer - border - padding))` using same-component constants or a cross-component `--_cl-*-radius` variable (never a global surface-radius variable).
- **State-only properties**: Set `default: null` when a property only applies in a pseudo/data state; gate disclosure triggers with `:not([data-open])`; mirror directional icons with `rtl.mirror` by semantic meaning.
- **Surfaces & colors**: Use `--cl-color-neutral-alpha-*` washes over unknown backdrops and `color-mix()` / `calc()` instead of adding per-step tokens.
- **Primitive wrappers**: Never type a styled Mosaic part with primitive `ComponentProps<Tag>` or re-export a primitive part directly onto a Mosaic namespace.
