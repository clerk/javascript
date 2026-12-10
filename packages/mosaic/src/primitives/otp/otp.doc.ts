import type { ComponentDoc } from '../../docs-schema';
import type { OtpInputProps } from './otp-input';
import type { OtpProps } from './otp-root';
import type { OtpSlotProps } from './otp-slot';

export default {
  name: 'Otp',
  description:
    'Headless, unstyled one-time-code input: one real `input` laid over drawn slots, so autofill, password managers, paste, undo and screen readers see a single field. `Otp.useOtp()` reads the value and the slot list inside the root.',
  useFor: [
    'entering a verification code sent by SMS or email',
    'an authenticator (TOTP) code field',
    'a fixed-length PIN split into one box per character',
  ],
  keywords: ['otp', 'one-time code', 'verification code', 'pin', 'totp', 'sms code', '2fa'],
  practices: [
    {
      do: true,
      text: 'Render one `Otp.Input` and one `Otp.Slot` per entry in `Otp.useOtp().slots`, keyed and indexed by `slot.index`.',
    },
    {
      do: true,
      text: 'Name the field with `aria-label` or `aria-labelledby` on `Otp.Input`, or a `<label>` for its `id`.',
    },
    { do: true, text: 'Pass `name` to submit the code from a plain `<form>`.' },
    {
      do: true,
      text: 'Give an interactive child of `Otp.Root` its own stacking context, such as `position: relative; z-index: 1`. The input covers the root.',
    },
    {
      do: false,
      text: 'Use the primitive where the styled `Otp` fits. Use `Otp` instead.',
    },
  ],
  parts: {
    'Otp.Root': {
      description:
        'Owns the value and the selection, and renders a `div`. Carries `data-empty`, `data-complete` and `data-disabled`.',
      props: {
        maxLength: { type: 'number', doc: 'The number of slots.' },
        value: { type: 'string', doc: 'The code, when controlled.' },
        defaultValue: { type: 'string', doc: 'The code on mount, when uncontrolled.', default: "''" },
        onValueChange: { type: '(value: string) => void', doc: 'Called with the full value on every change.' },
        onComplete: {
          type: '(value: string) => void',
          doc: 'Called when typing or pasting fills every slot, or a full code is pasted again.',
        },
        pattern: {
          type: 'OtpPattern',
          doc: 'The allowed characters. Others and whitespace are stripped.',
          default: "'digits'",
        },
        mask: {
          type: 'boolean',
          doc: 'Shows filled slots as dots and makes the input a password input.',
          default: 'false',
        },
        name: { type: 'string', doc: 'Submits the code from the input under this name.' },
        disabled: { type: 'boolean', doc: 'Disables the input.', default: 'false' },
        focusableWhenDisabled: {
          type: 'boolean',
          doc: 'Keeps a disabled input focusable as read-only and `aria-disabled`. It is not submitted.',
          default: 'false',
        },
        required: {
          type: 'boolean',
          doc: 'Makes a partial code fail form validation.',
          default: 'false',
        },
      },
    },
    'Otp.Input': {
      description:
        'The one `input` the code is typed into, laid over the root with `autocomplete="one-time-code"`. Takes `id` and the ARIA name. Widens past the last slot when a password manager adds its badge, so the badge sits after the slots.',
      props: {},
    },
    'Otp.Slot': {
      description:
        'One drawn character, hidden from assistive tech. Carries `data-active`, `data-filled`, `data-fake-caret` and `data-disabled`.',
      props: { index: { type: 'number', doc: 'The slot position, from `slot.index`.' } },
    },
  },
  examples: [
    {
      title: 'Six-digit code',
      code: `
<Otp.Root maxLength={6} onComplete={submit}>
  <Otp.Input aria-label='Verification code' />
  <Slots />
</Otp.Root>

function Slots() {
  const { slots } = Otp.useOtp();
  return slots.map(slot => <Otp.Slot key={slot.index} index={slot.index} />);
}
`,
    },
  ],
  related: ['Otp'],
  exports: {
    'Otp.useOtp': { description: 'Returns the value and the slot list inside an `Otp.Root`.' },
  },
} satisfies ComponentDoc<{
  'Otp.Root': OtpProps;
  'Otp.Input': OtpInputProps;
  'Otp.Slot': OtpSlotProps;
}>;
