import { applicationLogo } from '@clerk/mosaic/blocks/application-logo';
import type { AuthProvider } from '@clerk/mosaic/blocks/auth';
import type { FlowDirection } from '@clerk/mosaic/components/flow';
import type { UseFormResult } from '@clerk/mosaic/components/form';
import { useForm } from '@clerk/mosaic/components/form';
import type {
  SignInCodeMethod,
  SignInCodeValues,
  SignInFactorOneCodeViewProps,
  SignInFactorOneHelpViewProps,
  SignInFactorOneMethodsViewProps,
  SignInFactorOnePasswordValues,
  SignInFactorOnePasswordViewProps,
  SignInFactorTwoBackupCodeViewProps,
  SignInFactorTwoCodeViewProps,
  SignInFactorTwoMethod,
  SignInFactorTwoMethodsViewProps,
  SignInFactorTwoTotpViewProps,
  SignInMethod,
  SignInResetMethod,
  SignInResetPasswordValues,
  SignInResetPasswordViewProps,
  SignInScreen,
  SignInStartValues,
  SignInStartViewProps,
  SignInViewProps,
} from '@clerk/mosaic/features/sign-in';
import {
  SignInFactorOneCodeView,
  SignInFactorOnePasswordView,
  SignInFactorTwoBackupCodeView,
  SignInFactorTwoCodeView,
  SignInFactorTwoTotpView,
  SignInResetPasswordView,
  SignInResetPasswordWaitingView,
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
const PROVIDERS: readonly AuthProvider[] = [
  { id: 'oauth_google', name: 'Google', iconUrl: 'https://img.clerk.com/static/google.svg' },
  { id: 'oauth_github', name: 'GitHub', iconUrl: 'https://img.clerk.com/static/github.svg', monochromeIcon: true },
];
const MASKED_PHONE_CODE: SignInCodeMethod = { ...PHONE_CODE, identifier: '+*********00' };
const SECOND_FACTORS: readonly SignInFactorTwoMethod[] = [
  { id: 'totp', strategy: 'totp' },
  MASKED_PHONE_CODE,
  { id: 'backup_code', strategy: 'backup_code' },
];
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

const NO_PROVIDERS: Pick<SignInStartViewProps, 'providers' | 'isDisabled' | 'onSelectProvider'> = {
  providers: [],
  isDisabled: false,
  onSelectProvider: noop,
};
const IDLE_METHODS: SignInFactorOneMethodsViewProps = {
  ...NO_PROVIDERS,
  list: 'methods',
  methods: ALL_METHODS,
  onSelectMethod: noop,
  onShowHelp: noop,
  onBack: noop,
};
const PASSWORD_LIST_METHODS: readonly SignInMethod[] = [EMAIL_CODE, PHONE_CODE];
const IDLE_FORGOT_PASSWORD: SignInFactorOneMethodsViewProps = {
  ...NO_PROVIDERS,
  list: 'forgotPassword',
  methods: PASSWORD_LIST_METHODS,
  onResetPassword: noop,
  onSelectMethod: noop,
  onShowHelp: noop,
  onBack: noop,
};
const IDLE_PASSWORD_PWNED: SignInFactorOneMethodsViewProps = {
  ...NO_PROVIDERS,
  list: 'passwordPwned',
  methods: PASSWORD_LIST_METHODS,
  onResetPassword: noop,
  globalErrorMessage:
    'This password has been found as part of a breach and can not be used, please reset your password.',
  onSelectMethod: noop,
  onShowHelp: noop,
};
const IDLE_PASSWORD_COMPROMISED: SignInFactorOneMethodsViewProps = {
  ...NO_PROVIDERS,
  list: 'passwordCompromised',
  methods: PASSWORD_LIST_METHODS,
  globalErrorMessage:
    'Your password may be compromised. To protect your account, please continue with an alternative sign-in method. You will be required to reset your password after signing in.',
  onSelectMethod: noop,
  onShowHelp: noop,
};
const IDLE_HELP: SignInFactorOneHelpViewProps = { onEmailSupport: noop, onBack: noop };
const IDLE_SECOND_FACTORS: SignInFactorTwoMethodsViewProps = {
  methods: SECOND_FACTORS,
  onSelectMethod: noop,
  onShowHelp: noop,
  onBack: noop,
};

function Surface(props: Pick<SignInViewProps, 'screen'> & Partial<SignInViewProps>) {
  return (
    <SignInView
      direction={1}
      start={null}
      password={null}
      code={null}
      forgotPassword={IDLE_FORGOT_PASSWORD}
      passwordPwned={IDLE_PASSWORD_PWNED}
      passwordCompromised={IDLE_PASSWORD_COMPROMISED}
      resetPassword={null}
      methods={IDLE_METHODS}
      help={IDLE_HELP}
      noMethods={IDLE_HELP}
      factorTwoCode={null}
      factorTwoBackupCode={null}
      factorTwoMethods={IDLE_SECOND_FACTORS}
      factorTwoHelp={IDLE_HELP}
      taskChooseOrganization={null}
      taskResetPassword={null}
      taskSetupMfa={null}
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
          {...NO_PROVIDERS}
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
  const form = useForm<SignInCodeValues>({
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

function FactorTwoTotp({
  error,
  ...overrides
}: Partial<Omit<SignInFactorTwoTotpViewProps, 'form'>> & { error?: string }) {
  const form = useForm<SignInCodeValues>({
    initialValues: { code: error ? '111111' : '' },
    onSubmit: () => Promise.resolve(),
  });

  return (
    <Surface
      screen='factorTwoCode'
      factorTwoCode={
        <SignInFactorTwoTotpView
          form={withFieldError(form, 'code', error)}
          isResettingPassword={false}
          isPending={false}
          showsNewDeviceNotice={false}
          onUseAnotherMethod={noop}
          onExit={noop}
          {...overrides}
        />
      }
    />
  );
}

function FactorTwoCode({
  error,
  ...overrides
}: Partial<Omit<SignInFactorTwoCodeViewProps, 'form'>> & { error?: string }) {
  const form = useForm<SignInCodeValues>({
    initialValues: { code: error ? '111111' : '' },
    onSubmit: () => Promise.resolve(),
  });

  return (
    <Surface
      screen='factorTwoCode'
      factorTwoCode={
        <SignInFactorTwoCodeView
          method={MASKED_PHONE_CODE}
          applicationName={APPLICATION_NAME}
          form={withFieldError(form, 'code', error)}
          isPending={false}
          canExit
          showsNewDeviceNotice={false}
          isResettingPassword={false}
          onResend={noop}
          canResend={false}
          resendRemainingSeconds={27}
          onUseAnotherMethod={noop}
          onExit={noop}
          {...overrides}
        />
      }
    />
  );
}

function FactorTwoBackupCode({
  error,
  ...overrides
}: Partial<Omit<SignInFactorTwoBackupCodeViewProps, 'form'>> & { error?: string }) {
  const form = useForm<SignInCodeValues>({
    initialValues: { code: error ? 'not-a-code' : '' },
    onSubmit: () => Promise.resolve(),
  });

  return (
    <Surface
      screen='factorTwoBackupCode'
      factorTwoBackupCode={
        <SignInFactorTwoBackupCodeView
          form={withFieldError(form, 'code', error)}
          isResettingPassword={false}
          isPending={false}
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
  const code = useForm<SignInCodeValues>({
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
          isDisabled={start.isSubmitting}
          onSignUp={noop}
          providers={PROVIDERS}
          onSelectProvider={noop}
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
        ...NO_PROVIDERS,
        providers: PROVIDERS,
        list: 'methods',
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
  return (
    <Start
      isPending
      isDisabled
    />
  );
}

export function StartSocial() {
  return <Start providers={PROVIDERS} />;
}

export function StartSocialPending() {
  return (
    <Start
      providers={PROVIDERS}
      pendingProviderId='oauth_google'
      isDisabled
    />
  );
}

export function StartSocialReturnError() {
  return (
    <Start
      providers={PROVIDERS}
      globalErrorMessage='You did not grant access to your account.'
    />
  );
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

export function FactorOneAlternativeMethodsSocial() {
  return (
    <Surface
      screen='methods'
      methods={{ ...IDLE_METHODS, providers: PROVIDERS }}
    />
  );
}

export function FactorOneAlternativeMethodsSocialPending() {
  return (
    <Surface
      screen='methods'
      methods={{ ...IDLE_METHODS, providers: PROVIDERS, pendingProviderId: 'oauth_google', isDisabled: true }}
    />
  );
}

export function FactorOneHelp() {
  return <Surface screen='help' />;
}

export function FactorOneNoMethods() {
  return <Surface screen='noMethods' />;
}

const RESET_EMAIL_CODE: SignInResetMethod = {
  id: 'reset_password_email_code:idn_email',
  strategy: 'reset_password_email_code',
  emailAddressId: 'idn_email',
  identifier: EMAIL,
};
const RESET_PHONE_CODE: SignInResetMethod = {
  id: 'reset_password_phone_code:idn_phone',
  strategy: 'reset_password_phone_code',
  phoneNumberId: 'idn_phone',
  identifier: '+15555550100',
};
const NEW_PASSWORD = 'new-horse-battery';

function ResetPassword({
  error,
  mismatch = false,
  ...overrides
}: Partial<Omit<SignInResetPasswordViewProps, 'form'>> & { error?: string; mismatch?: boolean }) {
  const form = useForm<SignInResetPasswordValues>({
    initialValues: {
      password: error || mismatch ? NEW_PASSWORD : '',
      confirmPassword: mismatch ? `${NEW_PASSWORD}-2` : '',
      signOutOfOtherSessions: true,
    },
    onSubmit: () => Promise.resolve(),
  });
  const withErrors = withFieldError(
    withFieldError(form, 'password', error),
    'confirmPassword',
    mismatch ? 'Passwords don’t match.' : undefined,
  );

  return (
    <Surface
      screen='resetPassword'
      resetPassword={
        <SignInResetPasswordView
          identifier={EMAIL}
          form={withErrors}
          isPending={false}
          isRequired={false}
          onBack={noop}
          {...overrides}
        />
      }
    />
  );
}

export function FactorOnePasswordForgot() {
  return <FactorOne onForgotPassword={noop} />;
}

export function FactorOneForgotPassword() {
  return <Surface screen='forgotPassword' />;
}

export function FactorOneForgotPasswordSocial() {
  return (
    <Surface
      screen='forgotPassword'
      forgotPassword={{ ...IDLE_FORGOT_PASSWORD, providers: PROVIDERS }}
    />
  );
}

export function FactorOneForgotPasswordOnly() {
  return (
    <Surface
      screen='forgotPassword'
      forgotPassword={{ ...IDLE_FORGOT_PASSWORD, methods: [] }}
    />
  );
}

export function FactorOneResetEmailCode() {
  return (
    <FactorOneCode
      method={RESET_EMAIL_CODE}
      onUseAnotherMethod={undefined}
    />
  );
}

export function FactorOneResetPhoneCode() {
  return (
    <FactorOneCode
      method={RESET_PHONE_CODE}
      onUseAnotherMethod={undefined}
    />
  );
}

export function FactorOnePasswordPwned() {
  return <Surface screen='passwordPwned' />;
}

export function FactorOnePasswordCompromised() {
  return <Surface screen='passwordCompromised' />;
}

export function ResetPasswordForm() {
  return <ResetPassword />;
}

export function ResetPasswordRequired() {
  return (
    <ResetPassword
      isRequired
      globalErrorMessage='For security reasons, it is required to reset your password.'
    />
  );
}

export function ResetPasswordMismatch() {
  return <ResetPassword mismatch />;
}

export function ResetPasswordError() {
  return <ResetPassword error='Your password is too short. It must be at least 8 characters long.' />;
}

export function ResetPasswordPending() {
  return <ResetPassword isPending />;
}

export function ResetPasswordWaiting() {
  return (
    <Surface
      screen='resetPassword'
      resetPassword={
        <SignInResetPasswordWaitingView
          isPending={false}
          onContinue={noop}
          onBack={noop}
        />
      }
    />
  );
}

export function ResetPasswordSuccess() {
  return <Surface screen='resetPasswordSuccess' />;
}

export function FactorTwoAuthenticatorCode() {
  return <FactorTwoTotp />;
}

export function FactorTwoAuthenticatorOnly() {
  return <FactorTwoTotp onUseAnotherMethod={undefined} />;
}

export function FactorTwoAuthenticatorCodeError() {
  return <FactorTwoTotp error='Incorrect code' />;
}

export function FactorTwoActivationError() {
  return <FactorTwoTotp globalErrorMessage='The session could not be activated.' />;
}

export function FactorTwoPhoneCode() {
  return <FactorTwoCode />;
}

export function FactorTwoEmailCode() {
  return <FactorTwoCode method={EMAIL_CODE} />;
}

export function FactorTwoCodeResend() {
  return (
    <FactorTwoCode
      canResend
      resendRemainingSeconds={undefined}
    />
  );
}

export function FactorTwoCodeError() {
  return <FactorTwoCode error='Incorrect code' />;
}

export function FactorTwoCodePending() {
  return <FactorTwoCode isPending />;
}

export function FactorTwoBackupCodeCard() {
  return <FactorTwoBackupCode />;
}

export function FactorTwoBackupCodeError() {
  return <FactorTwoBackupCode error='Incorrect code' />;
}

export function FactorTwoAlternativeMethods() {
  return <Surface screen='factorTwoMethods' />;
}

export function FactorTwoHelp() {
  return <Surface screen='factorTwoHelp' />;
}

export function NewDeviceEmailCode() {
  return (
    <FactorTwoCode
      method={EMAIL_CODE}
      showsNewDeviceNotice
      onUseAnotherMethod={undefined}
    />
  );
}

export function NewDevicePhoneCode() {
  return <FactorTwoCode showsNewDeviceNotice />;
}

export function NewDeviceMethods() {
  return (
    <Surface
      screen='factorTwoMethods'
      factorTwoMethods={{ ...IDLE_SECOND_FACTORS, methods: [EMAIL_CODE, MASKED_PHONE_CODE] }}
    />
  );
}

export function Loading() {
  return <Surface screen='loading' />;
}
