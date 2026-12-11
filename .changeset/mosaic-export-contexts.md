---
'@clerk/mosaic': minor
---

**Breaking:** Remove four read hooks and two context value types.

| Before                     | After                                   |
| -------------------------- | --------------------------------------- |
| `useHeadingLevel()`        | `React.useContext(HeadingLevelContext)` |
| `useDirection()`           | `React.useContext(DirectionContext)`    |
| `Flow.useFlowStepActive()` | No replacement                          |
| `Panel.usePanelTitle()`    | No replacement                          |
| `DialogContextValue`       | No replacement                          |
| `DrawerContextValue`       | No replacement                          |

Find usages with `git grep -nE 'useHeadingLevel|useDirection|useFlowStepActive|usePanelTitle|DialogContextValue|DrawerContextValue'`.

`Card.Title`, `Card.Description` and `Panel.Title` still give up their ids inside an exiting `Flow.Step`. To focus a panel's title, pass a `ref` to `Panel.Title`.

A part rendered outside its root now throws `Must be rendered inside <Root>.`, naming the root.

Export default-props contexts for `Button`, `Card`, `Checkbox`, `Badge`, `ProviderButtonGroup`, `Avatar` and `Radio.Item` (`ButtonContext`, `CardContext`, and so on). `InputContext` now accepts any `Input` prop. Props set on the component win.

The nearest provider now wins for inputs in an `InputGroup`: the group's size and `ghost` variant override an outer `InputContext`, and a nested `InputGroup.Root` without a `size` takes its parent group's size. An input in a `Popover` or `Dialog` opened from an `InputGroup` no longer takes the group's size, variant, disabled or invalid state, and an avatar or text in one no longer takes the size, shape or styles of an `AvatarGroup` or `Card.Footer` it is opened from.
