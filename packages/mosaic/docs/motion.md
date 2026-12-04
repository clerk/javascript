# Motion

Read this when adding or changing transitions, hover/press color changes, or reduced-motion behavior. Raw durations, raw `cubic-bezier(...)`, exit easing, reduced-motion drops/offsets, and forbidden properties are enforced by `oxlint`.

## Curve & timing semantics

- `--cl-ease-default`: small-scale popup entrances.
- `--cl-ease-enter`: travel, sheets, and opacity entrances.
- `--cl-ease-exit`: exits (never enter/default easing).
- `--cl-ease-in-out`: visible layout collapse/expand.
- **Entrance geometry**: Scale popups with `scale = 1 - 6/d` (floored around `0.90`); opacity settles faster than transform on enter and shares duration on exit.
- **Color & state transitions**: Isolated controls arrive instantly (`0s`) and settle out over `--cl-duration-base` (`0.15s`), propagating `--_cl-icon-duration` to child icons. Traversed collection items (`item.styles.ts`) use `0s`/`0s` (no transition). Animate `text-decoration-color`, not thickness or offset.
- **Expanding/collapsing rows**: Use CSS grid `0fr ↔ 1fr` for static content, or `useMessageHeight` + `useHeldMessage` (`src/utils/feedback.tsx`) when content swaps while open (`align-content: end` + `HALF_GAP` mask/margin).
