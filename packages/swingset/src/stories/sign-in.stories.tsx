import { applicationLogo } from '@clerk/mosaic/blocks/application-logo';
import type { UseFormResult } from '@clerk/mosaic/components/form';
import { useForm } from '@clerk/mosaic/components/form';
import type {
  SignInCodeMethod,
  SignInFactorOneCodeValues,
  SignInFactorOneCodeViewProps,
  SignInFactorOnePasswordValues,
  SignInFactorOnePasswordViewProps,
  SignInStartValues,
  SignInStartViewProps,
} from '@clerk/mosaic/features/sign-in';
import {
  SignInFactorOneCodeView,
  SignInFactorOnePasswordView,
  SignInStartView,
  SignInView,
} from '@clerk/mosaic/features/sign-in';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

export { default as __source } from './sign-in.stories?raw';

export const meta: StoryMeta = {
  group: 'Authentication',
  status: 'wip',
  title: 'SignIn',
  label: 'Sign in',
  source: 'packages/mosaic/src/features/sign-in/sign-in.view.tsx',
};

const APPLICATION_NAME = 'Acme';
const APPLICATION_LOGO = applicationLogo({
  logoImageUrl: 'https://avatars.githubusercontent.com/u/49538330?v=4',
  applicationName: APPLICATION_NAME,
  homeUrl: 'https://example.com',
});
const EMAIL = 'ada@acme.com';
const EMAIL_CODE: SignInCodeMethod = { strategy: 'email_code', emailAddressId: 'idn_email', identifier: EMAIL };
const PHONE_CODE: SignInCodeMethod = { strategy: 'phone_code', phoneNumberId: 'idn_phone', identifier: '+15555550100' };
const PENDING_MS = 1000;

const noop = () => undefined;

function withFieldError<Values extends object>(
  form: UseFormResult<Values>,
  name: keyof Values,
  message: string | undefined,
): UseFormResult<Values> {
  return message
    ? { ...form, fields: { ...form.fields, [name]: { ...form.fields[name], feedback: { type: 'error', message } } } }
    : form;
}

function Start({ error, ...overrides }: Partial<Omit<SignInStartViewProps, 'form'>> & { error?: string }) {
  const form = useForm<SignInStartValues>({
    initialValues: { identifier: error ? 'grace@acme.com' : '' },
    onSubmit: () => Promise.resolve(),
  });

  return (
    <SignInView
      screen='start'
      start={
        <SignInStartView
          applicationName={APPLICATION_NAME}
          identifierField='email'
          form={withFieldError(form, 'identifier', error)}
          isPending={false}
          onSignUp={noop}
          {...overrides}
        />
      }
      factorOne={null}
      applicationLogo={APPLICATION_LOGO}
      renderBranding
    />
  );
}

function FactorOne({
  error,
  ...overrides
}: Partial<Omit<SignInFactorOnePasswordViewProps, 'form'>> & { error?: string }) {
  const form = useForm<SignInFactorOnePasswordValues>({
    initialValues: { password: error ? 'wrong-password' : '' },
    onSubmit: () => Promise.resolve(),
  });

  return (
    <SignInView
      screen='factorOne'
      start={null}
      factorOne={
        <SignInFactorOnePasswordView
          identifier={EMAIL}
          form={withFieldError(form, 'password', error)}
          isPending={false}
          onEditIdentifier={noop}
          {...overrides}
        />
      }
      applicationLogo={APPLICATION_LOGO}
      renderBranding
    />
  );
}

function FactorOneCode({
  error,
  ...overrides
}: Partial<Omit<SignInFactorOneCodeViewProps, 'form'>> & { error?: string }) {
  const form = useForm<SignInFactorOneCodeValues>({
    initialValues: { code: error ? '111111' : '' },
    onSubmit: () => Promise.resolve(),
  });

  return (
    <SignInView
      screen='factorOne'
      start={null}
      factorOne={
        <SignInFactorOneCodeView
          method={EMAIL_CODE}
          applicationName={APPLICATION_NAME}
          form={withFieldError(form, 'code', error)}
          isPending={false}
          canEditIdentifier
          onResend={noop}
          canResend={false}
          resendRemainingSeconds={27}
          onEditIdentifier={noop}
          {...overrides}
        />
      }
      applicationLogo={APPLICATION_LOGO}
      renderBranding
    />
  );
}

export function Default() {
  const [screen, setScreen] = useState<'start' | 'factorOne'>('start');
  const start = useForm<SignInStartValues>({
    initialValues: { identifier: '' },
    onSubmit: () => new Promise(resolve => setTimeout(resolve, PENDING_MS)),
    onSuccess: () => setScreen('factorOne'),
  });
  const factorOne = useForm<SignInFactorOnePasswordValues>({
    initialValues: { password: '' },
    onSubmit: () => new Promise(resolve => setTimeout(resolve, PENDING_MS)),
  });

  return (
    <SignInView
      screen={screen}
      start={
        <SignInStartView
          applicationName={APPLICATION_NAME}
          identifierField='email'
          form={start}
          isPending={start.isSubmitting}
          onSignUp={noop}
        />
      }
      factorOne={
        <SignInFactorOnePasswordView
          identifier={start.values.identifier || EMAIL}
          form={factorOne}
          isPending={factorOne.isSubmitting}
          onEditIdentifier={() => setScreen('start')}
        />
      }
      applicationLogo={APPLICATION_LOGO}
      renderBranding
    />
  );
}

export function StartEmail() {
  return <Start />;
}

export function StartUsername() {
  return <Start identifierField='username' />;
}

export function StartEmailOrUsername() {
  return <Start identifierField='email-or-username' />;
}

export function StartWaitlist() {
  return (
    <Start
      onSignUp={undefined}
      onJoinWaitlist={noop}
    />
  );
}

export function StartRestricted() {
  return <Start onSignUp={undefined} />;
}

export function StartError() {
  return <Start error="Couldn't find your account." />;
}

export function StartPending() {
  return <Start isPending />;
}

export function FactorOnePassword() {
  return <FactorOne />;
}

export function FactorOnePasswordError() {
  return <FactorOne error='Password is incorrect.' />;
}

export function FactorOneActivationError() {
  return <FactorOne globalErrorMessage='The session could not be activated.' />;
}

export function FactorOnePending() {
  return <FactorOne isPending />;
}

export function FactorOneEmailCode() {
  return <FactorOneCode />;
}

export function FactorOnePhoneCode() {
  return <FactorOneCode method={PHONE_CODE} />;
}

export function FactorOneCodeResend() {
  return (
    <FactorOneCode
      canResend
      resendRemainingSeconds={undefined}
    />
  );
}

export function FactorOneCodeError() {
  return <FactorOneCode error='Incorrect code' />;
}

export function FactorOneCodeExpired() {
  return <FactorOneCode globalErrorMessage='This verification has expired. You must create a new one.' />;
}

export function FactorOneCodePending() {
  return (
    <FactorOneCode
      isPending
      canEditIdentifier={false}
    />
  );
}
