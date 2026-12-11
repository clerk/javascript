---
'@clerk/mosaic': minor
---

**Breaking:** Remove the context read hooks. Read the exported context with `useContext` instead:

- `useHeadingLevel()` → `HeadingLevelContext`
- `useDirection()` → `DirectionContext`
- `Flow.useFlowStepActive()` → `FlowStepContext` (`.active`)
- `Panel.usePanelTitle()` → `PanelContext` (`.titleRef.current`)

A part rendered outside its root now throws `Must be rendered inside <Root>.`, naming the root.

Export default-props contexts for `Button`, `Card`, `Checkbox`, `Badge`, `ProviderButtonGroup`, `Avatar` and `Radio.Item` (`ButtonContext`, `CardContext`, and so on). `InputContext` now accepts any `Input` prop. Props set on the component win.

The nearest provider now wins for inputs in an `InputGroup`: the group's size and `ghost` variant override an outer `InputContext`, and a nested `InputGroup.Root` without a `size` takes its parent group's size. An input in a `Popover` or `Dialog` opened from an `InputGroup` no longer takes the group's size, variant, disabled or invalid state.
