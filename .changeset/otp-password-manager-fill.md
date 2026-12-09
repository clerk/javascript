---
'@clerk/mosaic': minor
---

**Breaking:** The OTP primitive is now one real input drawn as boxes, so password managers such as 1Password show their inline badge beside the code and fill it. Autofill, paste and screen readers see a single `autocomplete="one-time-code"` field. Several props are renamed (see below), and the styled `Otp` component's `ref` and label point at that input.

| Before                                                   | After                                                                       |
| -------------------------------------------------------- | --------------------------------------------------------------------------- |
| `length` on `Otp.Root` and the styled `Otp`              | `maxLength`                                                                 |
| `pattern`: `'numeric'` / `'alpha'` (default `'numeric'`) | `'digits'` / `'letters'` (default `'digits'`)                               |
| `useOtp().length`                                        | `useOtp().maxLength`                                                        |
| `OtpSlot` type (a slot read from `useOtp().slots`)       | `OtpSlotState`                                                              |
| Slot data `{ char: '', isActive, isFilled }`             | `{ char: null, active }` when empty                                         |
| `<Otp.Input index={slot.index} />` per slot              | `<Otp.Input aria-label='…' />` once, plus `<Otp.Slot index={slot.index} />` |
| `aria-label` / `aria-labelledby` on `Otp.Root`           | On `Otp.Input`                                                              |
| `id` on `Otp.Root` (applied to the first slot)           | `id` on `Otp.Input`                                                         |
| `Otp.Root` has `role="group"`                            | No role; the input is the named control                                     |
| Slots named "Character N of M"                           | Slots are `aria-hidden`                                                     |
| `data-active` / `data-filled` on each `Otp.Input`        | On each `Otp.Slot`, plus `data-fake-caret`                                  |
| A hidden `<input name>` submits the code                 | `Otp.Input` submits it under `name`                                         |
| Styled `Otp`: `.cl-otp-slot` is an `<input>`             | `.cl-otp-slot` is a `<div>`; the input is `.cl-otp-input`                   |

Find usages with `git grep -nE "<Otp\b|Otp\.(Root|Input)|useOtp|OtpSlot\b|Character [0-9]+ of|cl-otp-slot"`.
