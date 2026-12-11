---
'@clerk/mosaic': minor
---

**Breaking:** Replace the hooks that read a Mosaic context with the exported context itself. Read each one with React's `useContext`. The values are unchanged, except that `PanelContext` holds the title as a ref instead of a getter, and is `null` outside a `Panel.Root`.

| Before                                                              | After                                                                            |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `useHeadingLevel()` from `@clerk/mosaic/components/heading`         | `useContext(HeadingLevelContext)`                                                |
| `useDirection()` from `@clerk/mosaic/primitives/direction-provider` | `useContext(DirectionContext)`                                                   |
| `Flow.useFlowStepActive()` from `@clerk/mosaic/primitives/flow`     | `useContext(FlowStepContext).active`                                             |
| `const getTitle = Panel.usePanelTitle()`, then `getTitle()`         | `const panel = useContext(PanelContext)`, then `panel?.titleRef.current ?? null` |

Find usages with `git grep -nE "useHeadingLevel|useDirection|useFlowStepActive|usePanelTitle"`.

A part rendered outside its root now throws `Must be rendered inside <Root>.`, naming the root, such as `Must be rendered inside <Select.Root>.`

Export the default-props context of `Button`, `Checkbox`, `Badge`, `ProviderButtonGroup`, `Avatar` and `Radio.Item`: `ButtonContext`, `CheckboxContext`, `BadgeContext`, `ProviderButtonGroupContext`, `AvatarContext` and `RadioContext`. Provide a partial set of the component's props to set defaults for every instance inside it. A prop set on the component wins.

Export `CardContext` from `@clerk/mosaic/components/card`. It sets default props for every `Card.Root` inside it. A card nested in a card, or opened in a `Dialog` or `Popover`, does not inherit them.
