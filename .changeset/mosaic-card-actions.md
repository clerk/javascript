---
'@clerk/mosaic': minor
---

Add `Card.Actions` for a card's buttons. `layout` is `column`, `row` or `row-end`, and defaults to `row`, or `row-end` in a `size='lg'` card. Buttons in `column` and `row` are full width.

Add `density` to `Card.Root`. `relaxed`, for a card that is the whole page like sign-in, widens the space around the parts, centers every `Card.Header` and `Card.Footer`, enlarges the title, and makes the inputs and buttons inside `lg`.

The space between card parts is now the same whichever parts a card renders. The gap between a `Card.Header` title and its description grows from 2px to 4px. `Card.Media` is always centered, `Card.Footer` follows `align` and makes `Text` inside `xs` by default, and `Card.Banner` fades in without scaling.

Add `spacing='tight'` to `Separator`, for the "or" divider between sign-in options.

Add `align` to `Field.Description`, to center it under a centered control.

`Field.Label` trims the space above its capital letters in browsers that support `text-box-trim`, so the gap above a label matches the gap around it.

The `lg` size of `Button`, `Input` and `InputGroup` keeps `sm` text and only adds height.

`Otp` slots are square and at most 48px wide, so the row no longer stretches to fill its container. They shrink on a narrow screen and keep their shape, and the row is centered in a centered `Card`. Add `size='sm'` for 32px slots, and `groupSize` to split the slots into groups with a dash between them, like a device code.

Export `InputContext`. `Input`, `InputGroup`, `Combobox.Input`, `PasswordInput` and `PhoneInput` read their size from it, and `SubmitButton` and `ProviderButton` read their size from `ButtonContext`. A control's own `size` wins.

**Breaking:** `Link` without a `size` now takes the size of the text around it, instead of `md`. Pass `size='md'` to keep the old size.

| Before            | After                       |
| ----------------- | --------------------------- |
| `<Link>` is `md`  | `<Link>` inherits its size  |

Find usages with `git grep -n "<Link"`.
