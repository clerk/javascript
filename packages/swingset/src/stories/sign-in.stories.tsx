import { applicationLogo } from '@clerk/mosaic/blocks/application-logo';
import type { FlowDirection } from '@clerk/mosaic/components/flow';
import type { UseFormResult } from '@clerk/mosaic/components/form';
import { useForm } from '@clerk/mosaic/components/form';
import type {
  SignInCodeMethod,
  SignInFactorOneCodeValues,
  SignInFactorOneCodeViewProps,
  SignInFactorOneHelpViewProps,
  SignInFactorOneMethodsViewProps,
  SignInFactorOnePasswordValues,
  SignInFactorOnePasswordViewProps,
  SignInMethod,
  SignInScreen,
  SignInStartValues,
  SignInStartViewProps,
  SignInViewProps,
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
const PASSWORD_METHOD: SignInMethod = { id: 'password', strategy: 'password' };
const EMAIL_CODE: SignInCodeMethod = {
  id: 'email_code:idn_email',
  strategy: 'email_code',
  emailAddressId: 'idn_email',
  identifier: EMAIL,
};
const PHONE_CODE: SignInCodeMethod = {
  id: 'phone_code:idn_phone',
  strategy: 'phone_code',
  phoneNumberId: 'idn_phone',
  identifier: '+15555550100',
};
const ALL_METHODS: readonly SignInMethod[] = [EMAIL_CODE, PHONE_CODE, PASSWORD_METHOD];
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

const IDLE_METHODS: SignInFactorOneMethodsViewProps = {
  methods: ALL_METHODS,
  onSelectMethod: noop,
  onShowHelp: noop,
  onBack: noop,
};
const IDLE_HELP: SignInFactorOneHelpViewProps = { onEmailSupport: noop, onBack: noop };

function Surface(props: Pick<SignInViewProps, 'screen'> & Partial<SignInViewProps>) {
  return (
    <SignInView
      direction={1}
      start={null}
      password={null}
      code={null}
      methods={IDLE_METHODS}
      help={IDLE_HELP}
      noMethods={IDLE_HELP}
      applicationLogo={APPLICATION_LOGO}
      renderBranding
      {...props}
    />
  );
}

function Start({ error, ...overrides }: Partial<Omit<SignInStartViewProps, 'form'>> & { error?: string }) {
  const form = useForm<SignInStartValues>({
    initialValues: { identifier: error ? 'grace@acme.com' : '' },
    onSubmit: () => Promise.resolve(),
  });

  return (
    <Surface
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
    <Surface
      screen='password'
      password={
        <SignInFactorOnePasswordView
          identifier={EMAIL}
          form={withFieldError(form, 'password', error)}
          isPending={false}
          onEditIdentifier={noop}
          onUseAnotherMethod={noop}
          {...overrides}
        />
      }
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
    <Surface
      screen='code'
      code={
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
          onUseAnotherMethod={noop}
          {...overrides}
        />
      }
    />
  );
}

export function Default() {
  const [screen, setScreen] = useState<SignInScreen>('start');
  const [direction, setDirection] = useState<FlowDirection>(1);
  const [method, setMethod] = useState<SignInMethod>(PASSWORD_METHOD);
  const start = useForm<SignInStartValues>({
    initialValues: { identifier: '' },
    onSubmit: () => new Promise(resolve => setTimeout(resolve, PENDING_MS)),
    onSuccess: () => {
      setMethod(PASSWORD_METHOD);
      go('password', 1);
    },
  });
  const password = useForm<SignInFactorOnePasswordValues>({
    initialValues: { password: '' },
    onSubmit: () => new Promise(resolve => setTimeout(resolve, PENDING_MS)),
  });
  const code = useForm<SignInFactorOneCodeValues>({
    initialValues: { code: '' },
    onSubmit: () => new Promise(resolve => setTimeout(resolve, PENDING_MS)),
  });
  const identifier = start.values.identifier || EMAIL;
  const emailCode: SignInCodeMethod = { ...EMAIL_CODE, identifier };
  const methods: readonly SignInMethod[] = [emailCode, PHONE_CODE, PASSWORD_METHOD];

  function go(next: SignInScreen, nextDirection: FlowDirection) {
    setDirection(nextDirection);
    setScreen(next);
  }
  const openMethod = (selected: SignInMethod, nextDirection: FlowDirection) => {
    setMethod(selected);
    go(selected.strategy === 'password' ? 'password' : 'code', nextDirection);
  };

  return (
    <Surface
      screen={screen}
      direction={screen === 'start' ? -1 : direction}
      start={
        <SignInStartView
          applicationName={APPLICATION_NAME}
          identifierField='email'
          form={start}
          isPending={start.isSubmitting}
          onSignUp={noop}
        />
      }
      password={
        <SignInFactorOnePasswordView
          identifier={identifier}
          form={password}
          isPending={password.isSubmitting}
          onEditIdentifier={() => setScreen('start')}
          onUseAnotherMethod={() => go('methods', 1)}
        />
      }
      code={
        <SignInFactorOneCodeView
          method={method.strategy === 'phone_code' ? PHONE_CODE : emailCode}
          applicationName={APPLICATION_NAME}
          form={code}
          isPending={code.isSubmitting}
          canEditIdentifier={!code.isSubmitting}
          onResend={noop}
          canResend={false}
          resendRemainingSeconds={27}
          onEditIdentifier={() => setScreen('start')}
          onUseAnotherMethod={() => go('methods', 1)}
        />
      }
      methods={{
        methods: methods.filter(candidate => candidate.id !== method.id),
        onSelectMethod: id => {
          const selected = methods.find(candidate => candidate.id === id);
          if (selected) {
            code.reset();
            password.reset();
            openMethod(selected, 1);
          }
        },
        onShowHelp: () => go('help', 1),
        onBack: () => openMethod(method, -1),
      }}
      help={{ onEmailSupport: noop, onBack: () => go('methods', -1) }}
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

export function FactorOnePasswordOnly() {
  return (
    <FactorOne
      onUseAnotherMethod={undefined}
      onShowHelp={noop}
    />
  );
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

export function FactorOneAlternativeMethods() {
  return <Surface screen='methods' />;
}

export function FactorOneHelp() {
  return <Surface screen='help' />;
}

export function FactorOneNoMethods() {
  return <Surface screen='noMethods' />;
}
