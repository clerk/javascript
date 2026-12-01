---
'@clerk/mosaic': minor
---

Add `Card.Actions` for a card's buttons. `layout` is `column`, `row` or `row-end`, and defaults to `row`, or `row-end` in a `size='lg'` card. Buttons in `column` and `row` are full width.

Add `density` to `Card.Root`. `relaxed`, for a card that is the whole page like sign-in, widens the space around the parts, centers every `Card.Header` and `Card.Footer`, enlarges the title and the gap under it, and makes the inputs and buttons inside `lg`.

The space between card parts is now the same whichever parts a card renders. `Card.Media` is always centered, `Card.Footer` follows `align` and makes `Text` inside `xs` by default, and `Card.Banner` fades in without scaling.

A `Card` with `elevation='flush'` is narrower by the padding it drops, so its parts are as wide as in a framed card of the same `size` and `density`.

A `relaxed` card 384px wide or narrower, like on a phone, pads its parts 20px on each side instead of 32px. The space above and below is unchanged.

A labelled `Separator` trims its label to the letters' height in browsers that support `text-box-trim`, so the content on each side sits closer to the line.

Add `align` to `Field.Description`, to center it under a centered control.

The `lg` size of `Button`, `Input` and `InputGroup` keeps `sm` text and only adds height.

`Otp` slots are square and at most 48px wide, so the row no longer stretches to fill its container. They shrink on a narrow screen and keep their shape, and the row is centered in a centered `Card`. Add `size='sm'` for 32px slots, and `groupSize` to split the slots into groups with a dash between them, like a device code.

Export `InputContext`. `Input`, `InputGroup`, `Combobox.Input`, `PasswordInput` and `PhoneInput` read their size from it, and `SubmitButton` and `ProviderButton` read their size from `ButtonContext`. A control's own `size` wins.

The nearest provider of `InputContext` wins. A `Card` sets the control size for its contents, `lg` when `relaxed` and the default otherwise, so an `InputContext` around a card does not reach the inputs inside it. A `Dialog` or `Popover` popup resets `InputContext`, so the inputs inside it are not sized by a card or provider around it.

**Breaking:** `Link` without a `size` now takes the size of the text around it, instead of `md`. Pass `size='md'` to keep the old size.

| Before            | After                       |
| ----------------- | --------------------------- |
| `<Link>` is `md`  | `<Link>` inherits its size  |

Find usages with `git grep -n "<Link"`.
