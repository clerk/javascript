import { Field } from '@clerk/mosaic/components/field';
import type { OtpProps, OtpStatus } from '@clerk/mosaic/components/otp';
import { Otp } from '@clerk/mosaic/components/otp';
import { space } from '@clerk/mosaic/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState } from 'react';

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
      length: { 6: {}, 8: {} },
    },
    _defaultVariants: {
      status: 'neutral',
      size: 'md',
      length: '6',
    },
  },
};

const CORRECT_DIGITS = '12345678';
const CHECK_DELAY_MS = 800;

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
  const { length: lengthKnob, ...rest } = knobsAsProps(props);
  const length = Number(lengthKnob ?? 6);
  return (
    <CodePlayground
      key={length}
      {...rest}
      length={length}
    />
  );
}

function CodePlayground({ status: statusKnob, length, ...rest }: OtpProps) {
  const correctCode = CORRECT_DIGITS.slice(0, length);
  const [value, setValue] = useState('');
  const [result, setResult] = useState<OtpStatus>('neutral');
  const [checking, setChecking] = useState(false);
  const check = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(check.current), []);
  const status = statusKnob && statusKnob !== 'neutral' ? statusKnob : result;

  return (
    <Field.Root
      invalid={status === 'error'}
      disabled={checking}
      focusableWhenDisabled
      xstyle={styles.codeField}
    >
      <Otp
        {...rest}
        length={length}
        groupSize={length === 8 ? 4 : undefined}
        aria-label='Verification code'
        value={value}
        status={status}
        onValueChange={next => {
          setValue(next);
          setResult('neutral');
        }}
        onComplete={code => {
          setChecking(true);
          check.current = window.setTimeout(() => {
            setChecking(false);
            setResult(code === correctCode ? 'success' : 'error');
          }, CHECK_DELAY_MS);
        }}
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
        length={8}
        groupSize={4}
        pattern='alpha'
        size='sm'
      />
    </Field.Root>
  );
}
