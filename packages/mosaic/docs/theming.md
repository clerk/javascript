# Theming

Read this when adding styled components, tokens, `.cl-<slot>` classes, or `data-<axis>` attributes. `xstyle`, `src/styles/index.ts` exports, `light-dark()`, and `iconRegistry` bans are enforced by `oxlint` and `architecture.test.ts`.

## Public styling contract

- Consumers customize via `--cl-*` CSS variables, `.cl-<slot>` classes, and `data-<axis>` attributes. Mosaic CSS lives in `@layer` (`useCSSLayers: true`) so unlayered consumer overrides win cleanly.
- Remember CSS custom-property inheritance: overriding a seed token on `:root` updates derived tokens everywhere, whereas overriding a seed on a nested element only updates derived tokens re-evaluated at that scope.

## Color model

- Built from 6 seed colors (no gray scale) and 3 solid surface tiers (`page`, `surface`, `surface-subtle`).
- Use alpha washes (`--cl-color-neutral-alpha-*`) for subtle fills and borders so surfaces compose cleanly across light/dark and custom backdrops.
