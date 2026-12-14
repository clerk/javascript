# Component contexts

Read this when you add, change or read a React context in `src/components/`, `src/primitives/` or `src/blocks/`, or a component that takes default props from one, such as `ButtonContext`, `InputContext` or `TextContext`. It covers the two kinds of context, how each is provided and read, and how to keep providers cheap.

Worked examples: `Select.Root` in `src/primitives/select/select-root.tsx`, which provides three state contexts split by how often they change, and `Card.Root` and `Card.Actions` in `src/components/card/card.tsx`, which set button and input defaults. The helpers are in `src/primitives/utils/context.tsx`.

## Rules

### Naming and exports

Mosaic follows React Aria Components: a context is one of two kinds, and each kind has one name and one export rule.

- **Defaults context: `<Component>Context`, public.** Its value is `Partial<<Component>Props> | null`, the component reads it with `useContextProps`, and the component's `index.ts` exports it (`ButtonContext`, `CheckboxContext`, `CardContext`, `InputContext`).
- **Root-to-parts context: private.** No `index.ts` exports it. When the component also has a defaults context, name it `Internal<Component>Context` (`InternalAvatarContext`, `InternalCardContext`). Otherwise keep `<Component>Context` (`SelectContext`). A private value that a container passes to a component's styles is also `Internal*` (`InternalButtonContext`, `InternalAvatarStylesContext`).
- **A state context is public only when its value type is a documented contract that callers build on.** The public state contexts are `HeadingLevelContext` and `DirectionContext`, which any component can read without a root. A root-to-parts context, such as `PanelContext` or `FlowStepContext`, stays private even when its value would be useful to callers.
- **Export the context, never a `<X>Provider` alias or a read hook.** Callers write `<XContext.Provider>` or `<Provider values>`. Lint checks part of this: `mosaic/no-provider-alias` flags an exported `XContext.Provider` alias, and `mosaic/context-exports` flags an exported `Internal*Context` or a context exported under another name. It does not flag an exported read hook.

### Every context

- **Export the context and read it with `useContext`.** Do not wrap a read in a hook, such as `useFieldContext()` or `useHeadingLevel()`, and do not export a helper that derives from a context. One way to read every context keeps parts, features and callers alike. The exceptions are hooks that return a documented subset or behavior instead of the context value: `useGetPortalContainer`, which turns the provided container into a getter that resolves it on each call, `TagInput.useTagInput`, `Otp.useOtp` and `FileUpload.useFileUpload`, which render a part's state without exposing its internal context, and `Flow.useFlowAutoFocus`, which returns a ref for the element a step focuses when it enters.
- **A part that needs its root reads with `useRequiredContext(Context, 'Root')`.** The context defaults to `null`, and the second argument names the root as the user writes it: `useRequiredContext(SelectContext, 'Select.Root')` throws "Must be rendered inside <Select.Root>." Do not write the `null` check and `throw` by hand.
- **A part that works with or without a parent reads with `useContext` and handles `null`**: `React.useContext(FieldContext)?.orientation`.
- **A context with a safe default needs no `null`.** `DirectionContext` defaults to `'ltr'` and `FlowStepContext` to an active step, so readers use the value as is.
- **Derive in the provider, not in readers.** If parts would compute the same value from the context, compute it once in the provider and put the result in the value.
- **Memoize every provider value that is not a primitive.** Use a module constant per variant, or `useMemo` over the props and state it uses (`Select.Root`). A fresh object on each render re-renders every reader. `mosaic/stable-context-values` catches inline objects, arrays, functions and constructor calls in `<Context.Provider value>` and inline context-value pairs of the imported local `Provider` helper, including conditional result branches. It recognizes named imports ending in `Context` (including aliases) and local calls to React's imported `createContext`; this convention is not runtime type proof. The wrapper array and tuples may stay inline. Saved values and provider lists, arbitrary calls, member reads and namespace-imported contexts are not traced; keep those values stable too.
- **Keep fast-changing values in their own context.** `Select.Root` puts the highlighted index in `SelectHighlightContext`, so moving the highlight does not re-render parts that only read `SelectContext`.
- **Nest two or more providers with `Provider`**: `<Provider values={[[SelectContext, contextValue], [SelectItemsContext, itemsContextValue]]}>`.
- **Every public context has a flat name, exported from the unit's `index.ts`, never as a namespace member.** A compound exports `AvatarContext` beside `Avatar`, not `Avatar.Context`, so every context reads `<Name>Context` wherever it is imported.

### Default-prop contexts

- **A container that sets another component's default props uses that component's context** (`ButtonContext`, `InputContext`, `TextContext`). Its value is `Partial<Props> | null`. Do not add a context for one prop of another component, such as a group's `disabled`. Provide the component's own context instead: `ProviderButtonGroup` provides `ButtonContext` with `{ size, disabled }`.
- **Read defaults with `useContextProps`.** A prop set on the component wins, then the context, then the component's own default.
- **A group that sets its children's defaults takes those props itself, and has its own context.** A container sets the group's props through the group's context, never by reaching past it to the children's. `ProviderButtonGroup` reads `ProviderButtonGroupContext`, and a relaxed `Card.Root` provides it with `{ size: 'lg' }`.
- **A provider builds a fresh value from its own props and state.** It never reads the outer value of the context it provides, so the nearest provider wins and an outer value never leaks through. A part may read its root's context to build the value (`Card.Actions` takes the card's density from `InternalCardContext`).
- **A container provides every time it renders, even with nothing to set.** A default `Card.Root` provides `{}`, so a card nested in a relaxed card resets its controls to their own defaults.
- **A popup that portals out resets every default-prop context** a control inside it could read, by providing `null` (`Dialog.Popup`, `Popover.Popup`). Context crosses portals, so without the reset a popup opened from a relaxed card would get `lg` controls. When you add a default-prop context for a control that can sit directly in a popup, add it to those resets. `ProviderButtonGroupContext` is not reset, because provider buttons only sit in a card, which provides its own value.

## Reading state

```tsx
// Before: a hook per context, each with its own check and message
function useSelectContext() {
  const ctx = useContext(SelectContext);
  if (!ctx) {
    throw new Error('Select compound components must be used within <Select.Root>');
  }
  return ctx;
}
const select = useSelectContext();
const field = useOptionalFieldContext();

// After: the context is exported and read the same way everywhere
const select = useRequiredContext(SelectContext, 'Select.Root');
const field = React.useContext(FieldContext);
```

## Providing state

```tsx
// Before: an unmemoized value with a fast-changing field, nested by hand
<SelectContext.Provider value={{ ...state, activeIndex }}>
  <SelectItemsContext.Provider value={items}>{children}</SelectItemsContext.Provider>
</SelectContext.Provider>;

// After: memoized values, the highlight in its own context, one Provider
const contextValue = useMemo(() => ({ ...state }), [state]);
const highlightContextValue = useMemo(() => ({ activeIndex, selectedValues }), [activeIndex, selectedValues]);
<Provider
  values={[
    [SelectContext, contextValue],
    [SelectItemsContext, itemsContextValue],
    [SelectHighlightContext, highlightContextValue],
  ]}
>
  {children}
</Provider>;
```

## Providing and reading defaults

```tsx
// Before: merges the outer value, so it leaks through and a nested card cannot reset it
const parent = React.useContext(ButtonContext);
<ButtonContext.Provider value={{ ...parent, size: controlSize }}>

// After: a fresh value from the card's own props, provided on every render
const CONTROL_DEFAULTS = { default: {}, relaxed: { size: 'lg' } };
<ButtonContext.Provider value={CONTROL_DEFAULTS[density]}>
```

```tsx
export const Text = React.forwardRef(function MosaicText(rawProps, ref) {
  const { size = 'sm', color = 'foreground', ...rest } = useContextProps(rawProps, TextContext);
  // ...
});
```

Some readers predate this guide and resolve each prop with their own `??` chain (`ProviderButton`, `SubmitButton`, `PasswordInput`). Move one to `useContextProps` when you rewrite it.
