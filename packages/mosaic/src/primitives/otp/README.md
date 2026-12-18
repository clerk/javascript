# OTP

A headless one-time-code input. One real `<input>` sits over the root and holds the code; the
`<Otp.Slot>` boxes underneath only draw it. Autofill, password managers, paste, undo and screen
readers all see a single `autocomplete="one-time-code"` field. Supports a controlled or
uncontrolled value, a character `pattern`, masking, `disabled`, `required` and `<form>` submission
via `name`.

## When to Use

- SMS or email verification code entry.
- Authenticator (TOTP) code entry.
- Any fixed-length PIN or code shown as one box per character.

The primitive emits no styles of its own except the input's overlay: it is absolutely positioned
over the root, transparent, and clipped. Style the slots through their `data-*` attributes.

## Usage

```tsx
import { Otp } from '../../primitives/otp';

function VerifyCode() {
  return (
    <Otp.Root
      maxLength={6}
      onComplete={code => submit(code)}
    >
      <Otp.Input aria-label='Verification code' />
      <Slots />
    </Otp.Root>
  );
}

function Slots() {
  const { slots } = Otp.useOtp();
  return slots.map(slot => (
    <Otp.Slot
      key={slot.index}
      index={slot.index}
    />
  ));
}
```

`useOtp()` returns `{ value, maxLength, disabled, complete, slots, activeIndex, clear, focus }`. Each
entry in `slots` is `{ index, char, active, hasFakeCaret }`, where `char` is `null` for an empty slot. It must be called inside
`<Otp.Root>`.

The input covers the whole root, so any interactive child of the root, such as a clear button,
needs its own stacking context (`position: relative; z-index: 1`).

### Controlled

```tsx
const [code, setCode] = useState('');

<Otp.Root
  maxLength={6}
  value={code}
  onValueChange={setCode}
>
  <Otp.Input aria-label='Verification code' />
  <Slots />
</Otp.Root>;
```

### Inside a form

Pass `name` to submit the code from the input. A form reset restores the default value.

```tsx
<form action={verify}>
  <Otp.Root
    maxLength={6}
    name='code'
    required
  >
    <Otp.Input aria-label='Verification code' />
    <Slots />
  </Otp.Root>
  <button type='submit'>Verify</button>
</form>
```

## Password managers

1Password, LastPass, Dashlane and Bitwarden only show their inline badge on a field wide enough to hold it.
The input spans every slot, so they treat it as one code field. When one of their badges appears,
the input widens past the last slot so the badge sits after the boxes instead of over the last one.
A wrapper clips the extra width, so it never overflows or scrolls the layout around it. Bitwarden names its badge element at
random, so it is found by the `z-index: 2147483647 !important` it sets last in the element's inline style.

## Parts

| Part        | Default Element | Description                                                     |
| ----------- | --------------- | --------------------------------------------------------------- |
| `Otp.Root`  | `<div>`         | Owns the value and the selection, provides context              |
| `Otp.Input` | `<input>`       | The one field the code is typed into; takes `id` and ARIA names |
| `Otp.Slot`  | `<div>`         | One drawn character, hidden from assistive tech                 |

All parts accept a `render` prop and the standard HTML attributes of their default element.

## Props

### `Otp.Root`

| Prop                    | Type                                      | Default    | Description                                                        |
| ----------------------- | ----------------------------------------- | ---------- | ------------------------------------------------------------------ |
| `maxLength`             | `number`                                  | —          | Number of slots (required)                                         |
| `value`                 | `string`                                  | —          | Controlled value                                                   |
| `defaultValue`          | `string`                                  | `''`       | Initial value (uncontrolled)                                       |
| `onValueChange`         | `(value: string) => void`                 | —          | Called with the full value on every change                         |
| `onComplete`            | `(value: string) => void`                 | —          | Called when the code becomes full, or a full code is pasted again  |
| `pattern`               | `'digits' \| 'letters' \| 'alphanumeric'` | `'digits'` | Allowed characters; a paste with anything else is ignored          |
| `mask`                  | `boolean`                                 | `false`    | Shows filled slots as dots and makes the input a password input    |
| `name`                  | `string`                                  | —          | Submits the code under this name                                   |
| `disabled`              | `boolean`                                 | `false`    | Disables the input                                                 |
| `focusableWhenDisabled` | `boolean`                                 | `false`    | Keeps a disabled input focusable as read-only; it is not submitted |
| `required`              | `boolean`                                 | `false`    | Makes a partial code fail form validation                          |

### `Otp.Slot`

| Prop    | Type     | Default | Description                                           |
| ------- | -------- | ------- | ----------------------------------------------------- |
| `index` | `number` | —       | The slot's `0`-based position (from `useOtp().slots`) |

## Keyboard

The selection always covers one slot, so typing replaces the character under it.

| Key                        | Behavior                                                       |
| -------------------------- | -------------------------------------------------------------- |
| character                  | Fills the active slot and moves to the next one                |
| `Backspace`                | Deletes the character before the caret, or the selected one    |
| `Ctrl`/`Cmd` + `Backspace` | Clears the whole code                                          |
| `Delete`                   | Deletes the selected character and keeps the caret there       |
| `ArrowLeft`/`ArrowRight`   | Moves a slot at a time                                         |
| `Ctrl`/`Cmd` + arrow       | Jumps to the first character or after the code                 |
| `Home`/`ArrowUp`           | Goes to the first character                                    |
| `End`/`ArrowDown`          | Goes to the empty slot after the code, or its last character   |
| `Ctrl`/`Cmd` + `A`         | Selects the whole code; every slot is active                   |
| paste                      | A whole code replaces the value; spaces and dashes are dropped |

Pressing a filled slot selects it. Pressing an empty slot goes to the slot after the code. Under
`<DirectionProvider direction="rtl">` the arrows swap.

## Data Attributes

| Attribute         | Applies To        | Description                                                   |
| ----------------- | ----------------- | ------------------------------------------------------------- |
| `data-empty`      | Root              | Present when no character has been entered                    |
| `data-complete`   | Root              | Present when every slot is filled                             |
| `data-disabled`   | Root, Input, Slot | Present when disabled                                         |
| `data-active`     | Slot              | Present when the slot is selected or takes the next character |
| `data-filled`     | Slot              | Present when the slot holds a character                       |
| `data-fake-caret` | Slot              | Present when the slot is active and empty                     |

## ARIA

- Name `Otp.Input` with `aria-label`, `aria-labelledby` or a `<label>` for its `id`.
- Slots are `aria-hidden`; a screen reader reads the input's value.
- With `focusableWhenDisabled`, the input is `readonly` and `aria-disabled`, and leaves out `name`.
