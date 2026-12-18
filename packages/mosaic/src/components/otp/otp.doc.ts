import type { ComponentDoc } from '../../docs-schema';
import type { OtpProps } from './otp';

export default {
  name: 'Otp',
  description:
    'A fixed-length verification code field: one input drawn as a box per character. Typing fills the boxes in order, and a pasted or autofilled code fills every box. The ref points at the input.',
  useFor: ['a one-time code input', 'an email or SMS verification code', 'a TOTP code from an authenticator app'],
  keywords: ['otp', 'one-time code', 'verification code', 'pin', '2fa', 'mfa', 'code input'],
  practices: [
    { do: true, text: 'Render it inside `Field.Root` so the label names the code field and errors mark it invalid.' },
    { do: true, text: 'Pass `name` when it sits in a plain `<form>`. The code field submits the whole code.' },
  ],
  parts: {
    Otp: {
      description:
        'One code input drawn as boxes, so password managers and autofill see a single `one-time-code` field and place their badge after the last box. Carries `data-status`, `data-size` and `data-disabled`; each box is a `cl-otp-slot`. The boxes and arrow keys stay left to right on right-to-left pages. The focus ring is `cl-otp-ring`, with `data-glide` from a key press until the next click, paste or blur; set `--cl-otp-ring-duration` to change the glide, or `0s` to turn it off. Centered in a centered `Card`.',
      slot: 'cl-otp',
      props: {
        maxLength: { type: 'number', doc: 'The number of boxes.', default: '6' },
        value: { type: 'string', doc: 'The code, when controlled.' },
        defaultValue: { type: 'string', doc: 'The code on mount, when uncontrolled.', default: "''" },
        onValueChange: { type: '(value: string) => void', doc: 'Called with the whole code on every change.' },
        onComplete: {
          type: '(value: string) => void',
          doc: 'Called with the code when typing or pasting fills every box, or a full code is pasted again.',
        },
        pattern: {
          type: "'digits' | 'letters' | 'alphanumeric'",
          doc: '`digits`, `letters` or `alphanumeric`. Other characters are dropped.',
          default: "'digits'",
        },
        size: {
          type: "'sm' | 'md'",
          doc: 'The size of each box. Boxes stay square and shrink on a narrow row.',
          default: "'md'",
        },
        groupSize: {
          type: 'number',
          doc: 'Splits the boxes into groups of this many, with a dash between groups, like a device code.',
        },
        mask: { type: 'boolean', doc: 'Masks each box like a password.', default: 'false' },
        status: {
          type: 'OtpStatus',
          doc: 'Colors every box for the outcome: `neutral`, `success` or `error`.',
          default: '`error` when the enclosing `Field` is invalid, else `neutral`',
        },
        name: { type: 'string', doc: 'Submits the code under this name.' },
      },
    },
  },
  examples: [
    {
      title: 'A code field',
      code: `
<Field.Root>
  <Field.Label>Verification code</Field.Label>
  <Otp onComplete={onSubmitCode} />
</Field.Root>
`,
    },
  ],
  related: ['Field'],
} satisfies ComponentDoc<{ Otp: OtpProps }>;
