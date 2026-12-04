# Component contexts

Read this when adding or changing a React context in `src/components/` or `src/primitives/`. Merging outer context into a provider (`{ ...parent, ... }`) is enforced by `oxlint` (`mosaic/no-context-merge-provide`).

## Rules

- Distinguish **root contexts** (intra-component state, default `null`, guard hook throws outside root), **default-prop contexts** (component defaults consumed via `useContextProps`), **group contexts** (owned by a group — never reach past a group to children's context), and **plain single-value contexts**.
- Containers provide their default-prop context on every render (even `{}`) with a stable value (module const or `useMemo`) so nested containers reset cleanly.
- Portaled popups (`Dialog.Popup`, `Popover.Popup`, `Drawer.Popup`, `Menu.Popup`) must reset all default-prop contexts (except `ProviderButtonGroupContext`).
