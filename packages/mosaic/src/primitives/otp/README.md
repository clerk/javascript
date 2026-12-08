# OTP

A headless one-time-password (OTP / PIN) input. The value is a single string; each character is
rendered by its own `<Otp.Input>` slot, so you style each box yourself. Typing advances focus,
`Backspace` walks back, arrows/Home/End move between slots, and pasting a full code distributes it
across the slots. Supports controlled/uncontrolled value, a character `pattern`, masking, a
`disabled` state, and optional `<form>` submission via `name`.

## When to Use

- SMS / email verification code entry.
- Authenticator (TOTP) code entry.
- Any fixed-length PIN or code split into per-character boxes.

Each slot is a real, individually styleable `<input>` — the primitive emits zero styles and injects
no global CSS. Everything is driven by `data-*` attributes.

## Usage

```tsx
import { Otp } from '../../primitives/otp';

function VerifyCode() {
  return (
    <Otp.Root
      length={6}
      aria-label='Verification code'
      onComplete={code => submit(code)}
    >
      <Slots />
    </Otp.Root>
  );
}

// Render one Input per slot from the live slot list.
function Slots() {
  const { slots } = Otp.useOtp();
  return slots.map(slot => (
    <Otp.Input
      key={slot.index}
      index={slot.index}
    />
  ));
}
```

`useOtp()` returns `{ value, length, disabled, complete, slots, activeIndex, clear, focus }`. Each
entry in `slots` is `{ index, char, isActive, isFilled }`, so you can render decorations (a caret, a
separator) around the boxes. It must be called inside `<Otp.Root>`.

### Controlled

```tsx
const [code, setCode] = useState('');

<Otp.Root
  length={6}
  value={code}
  onValueChange={setCode}
>
  <Slots />
</Otp.Root>;
```

### Inside a form

Pass `name` to submit the combined value through a hidden input:

```tsx
<form action={verify}>
  <Otp.Root
    length={6}
    name='code'
  >
    <Slots />
  </Otp.Root>
  <button type='submit'>Verify</button>
</form>
```

### Capitals

`uppercase` capitalizes every value the field accepts, so a code typed or pasted in lowercase is
shown, reported and submitted in capitals. Leave the value as `onValueChange` reports it; the field
does the capitalizing.

```tsx
<Otp.Root
  length={8}
  pattern='alpha'
  uppercase
>
  <Slots />
</Otp.Root>
```

### Masked / alphanumeric

```tsx
<Otp.Root
  length={4}
  mask
  pattern='alphanumeric'
>
  <Slots />
</Otp.Root>
```

## Parts

| Part        | Default Element | Description                                                 |
| ----------- | --------------- | ----------------------------------------------------------- |
| `Otp.Root`  | `<div>`         | Owns the value + focus, provides context, submits the value |
| `Otp.Input` | `<input>`       | A single character slot (render one per `slots` entry)      |

`Otp.useOtp()` is a hook (not a component) for reading the value and driving custom UI. It must be
called inside `Otp.Root`.

## Props

### `Otp.Root`

| Prop            | Type                                     | Default     | Description                                                                    |
| --------------- | ---------------------------------------- | ----------- | ------------------------------------------------------------------------------ |
| `length`        | `number`                                 | —           | Number of slots (required)                                                     |
| `value`         | `string`                                 | —           | Controlled value                                                               |
| `defaultValue`  | `string`                                 | `''`        | Initial value (uncontrolled)                                                   |
| `onValueChange` | `(value: string) => void`                | —           | Called with the full value on every change                                     |
| `onComplete`    | `(value: string) => void`                | —           | Called when typing or pasting fills every slot, or a full code is pasted again |
| `pattern`       | `'numeric' \| 'alpha' \| 'alphanumeric'` | `'numeric'` | Allowed characters; others are stripped                                        |
| `uppercase`     | `boolean`                                | `false`     | Store and show letters in capitals, however they are typed, pasted or passed   |
| `mask`          | `boolean`                                | `false`     | Render slots as password inputs                                                |
| `name`          | `string`                                 | —           | Submit the value via a hidden input under this name                            |
| `disabled`      | `boolean`                                | `false`     | Disable every slot                                                             |

### `Otp.Input`

| Prop    | Type     | Default | Description                                           |
| ------- | -------- | ------- | ----------------------------------------------------- |
| `index` | `number` | —       | The slot's `0`-based position (from `useOtp().slots`) |

Both parts accept a `render` prop for polymorphic rendering and standard HTML attributes for their
default element.

## Keyboard

| Key                        | Behavior                                                          |
| -------------------------- | ----------------------------------------------------------------- |
| character                  | Fills the slot and moves focus to the next slot                   |
| `Backspace`                | Clears the slot, or the previous slot when already empty          |
| `Ctrl`/`Cmd` + `Backspace` | Clears the whole value and focuses the first slot                 |
| `Delete`                   | Clears the current slot                                           |
| `ArrowLeft`/`ArrowRight`   | Moves focus to the previous / next slot                           |
| `Ctrl`/`Cmd` + arrow       | Jumps focus to the first / last-entered slot                      |
| `Home`/`ArrowUp`           | Moves focus to the first slot                                     |
| `End`/`ArrowDown`          | Moves focus to the last-entered slot                              |
| paste                      | Distributes the pasted code across the slots from the focus point |

Focus can't skip past the first empty slot: clicking, arrowing, or tabbing onto an empty slot beyond
it snaps focus back to the first empty slot (so an empty field always focuses the first slot).

Arrow keys follow reading order. Under `<DirectionProvider direction="rtl">`, `ArrowLeft` moves to the next slot and `ArrowRight` to the previous one; `Home`/`End`
and the `Ctrl`/`Cmd` boundary jumps stay logical (first / last-entered).

## Data Attributes

| Attribute       | Applies To  | Description                                |
| --------------- | ----------- | ------------------------------------------ |
| `data-empty`    | Root        | Present when no character has been entered |
| `data-complete` | Root        | Present when every slot is filled          |
| `data-disabled` | Root, Input | Present when disabled                      |
| `data-active`   | Input       | Present when the slot holds focus          |
| `data-filled`   | Input       | Present when the slot holds a character    |

## ARIA

- `Root` is a `role="group"`; give it an `aria-label` (or `aria-labelledby`) describing the code.
- `Root`'s `id` lands on the first `Input`, not the group, so a `<label htmlFor>` targets a real
  control and clicking it focuses the code. Remaining slots take `${id}-2`, `${id}-3`, and so on.
- The first `Input` inherits the group's name (from `aria-labelledby`, then `aria-label`), or is
  left to a native `<label>`. The rest get a default `aria-label` of `"Character N of M"`,
  overridable per input.
- Slots use a roving tab index: `Tab` enters the group at the next empty slot and leaves in one step.
- When `name` is set, the hidden form input is `aria-hidden`, removed from the tab order, and
  disabled alongside the field so a disabled code submits nothing.
- `required` is applied to each slot rather than the hidden input, which is `readOnly` and so barred
  from constraint validation. A partially entered code fails validation on its first empty slot.
