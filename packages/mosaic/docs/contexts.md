# Component contexts

Read this when you add or change a React context in `src/components/` or `src/primitives/`, or a component that takes default props from one, such as `ButtonContext`, `InputContext` or `TextContext`. It covers which kind of context to use, and how contexts that set another component's default props are provided, read and reset.

Worked examples: `Card.Root` and `Card.Actions` in `src/components/card/card.tsx`, which set button and input defaults, and `Popover.Popup` in `src/components/popover/popover.tsx`, which resets them.

## Rules

- **Parts of one component share state through a root context.** It defaults to `null`, and its hook throws outside the root (`useInputGroupContext`). Parts read it to build what they render.
- **A container that sets another component's default props uses that component's context** (`ButtonContext`, `InputContext`, `TextContext`). Do not add a context for one prop of another component, such as a group's `disabled`. Provide the component's own context instead: `ProviderButtonGroup` provides `ButtonContext` with `{ size, disabled }`.
- **A group that sets its children's defaults takes those props itself, and has its own context.** A container sets the group's props through the group's context, never by reaching past it to the children's. `ProviderButtonGroup` reads `ProviderButtonGroupContext`, and a relaxed `Card.Root` provides it with `{ size: 'lg' }`.
- **A provider builds a fresh value from its own props and state.** It never reads the outer value of the context it provides, so the nearest provider wins and an outer value never leaks through. A part may read its root's context to build the value (`Card.Actions` takes the card's density from `CardContext`).
- **A container provides every time it renders, even with nothing to set.** A default `Card.Root` provides `{}`, so a card nested in a relaxed card resets its controls to their own defaults.
- **Read defaults with `useContextProps`** (`src/utils/context.ts`). A prop set on the component wins, then the context, then the component's own default.
- **A popup that portals out resets every default-prop context** a control inside it could read, by providing `null` or `{}` (`Dialog.Popup`, `Popover.Popup`). Context crosses portals, so without the reset a popup opened from a relaxed card would get `lg` controls. When you add a default-prop context for a control that can sit directly in a popup, add it to those resets. `ProviderButtonGroupContext` is not reset, because provider buttons only sit in a card, which provides its own value.
- **A single value a part needs from its parent can be a plain context** (`DataListContext`, `ShowCloseButtonContext`), provided fresh and read with `useContext`.

## Providing defaults

```tsx
// Before: merges the outer value, so it leaks through and a nested card cannot reset it
const parent = React.useContext(ButtonContext);
<ButtonContext.Provider value={{ ...parent, size: controlSize }}>

// After: a fresh value from the card's own props, provided on every render
const CONTROL_DEFAULTS = { default: {}, relaxed: { size: 'lg' } };
<ButtonContext.Provider value={CONTROL_DEFAULTS[density]}>
```

Keep the value stable: a module constant per variant, or `useMemo` over the props it uses.

## Reading defaults

```tsx
export const Text = React.forwardRef(function MosaicText(rawProps, ref) {
  const { size = 'sm', color = 'foreground', ...rest } = useContextProps(rawProps, TextContext);
  // ...
});
```

Some readers predate this guide and resolve each prop with their own `??` chain (`Button`, `Input`). Move one to `useContextProps` when you rewrite it.
