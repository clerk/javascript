import { Field } from '@clerk/mosaic/components/field';
import type { OtpProps, OtpStatus } from '@clerk/mosaic/components/otp';
import { Otp } from '@clerk/mosaic/components/otp';
import { space } from '@clerk/mosaic/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

// Exposes this file's own source (via the `?raw` webpack rule) so each `<Story>` example
// renders a code footer with its function's source. See `StoryModule.__source`.
export { default as __source } from './otp.component.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'OTP',
  source: 'packages/mosaic/src/components/otp/otp.tsx',
  styles: {
    _variants: {
      status: { neutral: {}, success: {}, error: {} },
      size: { sm: {}, md: {} },
      maxLength: { 6: {}, 8: {} },
    },
    _defaultVariants: {
      status: 'neutral',
      size: 'md',
      maxLength: '6',
    },
  },
};

const CORRECT_DIGITS = '12345678';

const styles = stylex.create({
  codeField: {
    alignContent: 'start',
    display: 'grid',
    gap: space['2'],
    justifyItems: 'start',
    minHeight: space['20'],
  },
  stack: {
    display: 'grid',
    gap: 8,
    justifyItems: 'start',
  },
});

function knobsAsProps(props: Record<string, unknown>) {
  return props as unknown as OtpProps;
}

export function Default(props: Record<string, unknown>) {
  const { maxLength: lengthKnob, ...rest } = knobsAsProps(props);
  const maxLength = Number(lengthKnob ?? 6);
  return (
    <CodePlayground
      key={maxLength}
      {...rest}
      maxLength={maxLength}
    />
  );
}

function CodePlayground({ status: statusKnob, maxLength, ...rest }: OtpProps) {
  const correctCode = CORRECT_DIGITS.slice(0, maxLength);
  const [value, setValue] = useState('');
  const [result, setResult] = useState<OtpStatus>('neutral');
  const status = statusKnob && statusKnob !== 'neutral' ? statusKnob : result;

  return (
    <Field.Root
      invalid={status === 'error'}
      xstyle={styles.codeField}
    >
      <Otp
        {...rest}
        maxLength={maxLength}
        groupSize={maxLength === 8 ? 4 : undefined}
        aria-label='Verification code'
        value={value}
        status={status}
        onValueChange={next => {
          setValue(next);
          setResult('neutral');
        }}
        onComplete={code => setResult(code === correctCode ? 'success' : 'error')}
      />
      <Field.Message>
        <Field.Error>{status === 'error' ? 'Incorrect code. Try again.' : undefined}</Field.Error>
      </Field.Message>
    </Field.Root>
  );
}

export function WithField() {
  return (
    <Field.Root
      required
      xstyle={styles.stack}
    >
      <Field.Label>Verification code</Field.Label>
      <Otp name='code' />
      <Field.Description>Enter the code we sent to your device.</Field.Description>
    </Field.Root>
  );
}

export function Success() {
  return (
    <Field.Root xstyle={styles.stack}>
      <Otp
        status='success'
        defaultValue='123456'
        aria-label='Verification code'
      />
      <Field.Description>Success</Field.Description>
    </Field.Root>
  );
}

export function Error() {
  return (
    <Field.Root
      invalid
      xstyle={styles.stack}
    >
      <Otp
        defaultValue='123456'
        aria-label='Verification code'
      />
      <Field.Message>
        <Field.Error>Incorrect code</Field.Error>
      </Field.Message>
    </Field.Root>
  );
}

export function Pending() {
  return (
    <Field.Root
      disabled
      focusableWhenDisabled
      xstyle={styles.stack}
    >
      <Otp
        defaultValue='123456'
        aria-label='Verification code'
      />
    </Field.Root>
  );
}

export function Disabled() {
  return (
    <Otp
      disabled
      defaultValue='123'
      aria-label='Verification code'
    />
  );
}

export function DeviceCode() {
  return (
    <Field.Root xstyle={styles.stack}>
      <Field.Label>Device code</Field.Label>
      <Otp
        maxLength={8}
        groupSize={4}
        pattern='letters'
        size='sm'
      />
    </Field.Root>
  );
}
