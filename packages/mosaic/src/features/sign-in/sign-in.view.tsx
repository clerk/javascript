import { ApplicationLogo } from '../../blocks/application-logo';
import { AuthLoading } from '../../blocks/auth';
import { Card } from '../../components/card';
import { Flow } from '../../components/flow';
import { useMessages } from '../../localization';
import type { SignInViewProps } from './sign-in.types';
import { SignInFactorOneHelpView, SignInFactorOneNoMethodsView } from './sign-in-factor-one/sign-in-factor-one-help';
import { SignInFactorOneMethodsView } from './sign-in-factor-one/sign-in-factor-one-methods';
import { SignInFactorTwoMethodsView } from './sign-in-factor-two/sign-in-factor-two-methods';
import { SignInResetPasswordSuccessView } from './sign-in-reset-password/sign-in-reset-password-success';

export function SignInView(props: SignInViewProps) {
  const { applicationLogo, renderBranding } = props;
  const m = useMessages('signIn');

  return (
    <Card.Root
      density='relaxed'
      renderBranding={renderBranding}
    >
      {applicationLogo ? <ApplicationLogo {...applicationLogo} /> : null}
      <Flow.Root
        value={props.screen}
        direction={props.direction}
        state={props}
      >
        {({
          start,
          password,
          code,
          methods,
          forgotPassword,
          passwordPwned,
          passwordCompromised,
          help,
          noMethods,
          factorTwoCode,
          factorTwoBackupCode,
          factorTwoMethods,
          factorTwoHelp,
          resetPassword,
          taskChooseOrganization,
          taskResetPassword,
          taskSetupMfa,
        }) => (
          <>
            <Flow.Step ids={['start']}>{start}</Flow.Step>
            <Flow.Step ids={['password']}>{password}</Flow.Step>
            <Flow.Step ids={['code']}>{code}</Flow.Step>
            <Flow.Step ids={['methods']}>
              <SignInFactorOneMethodsView {...methods} />
            </Flow.Step>
            <Flow.Step ids={['forgotPassword']}>
              <SignInFactorOneMethodsView {...forgotPassword} />
            </Flow.Step>
            <Flow.Step ids={['passwordPwned']}>
              <SignInFactorOneMethodsView {...passwordPwned} />
            </Flow.Step>
            <Flow.Step ids={['passwordCompromised']}>
              <SignInFactorOneMethodsView {...passwordCompromised} />
            </Flow.Step>
            <Flow.Step ids={['help']}>
              <SignInFactorOneHelpView {...help} />
            </Flow.Step>
            <Flow.Step ids={['noMethods']}>
              <SignInFactorOneNoMethodsView {...noMethods} />
            </Flow.Step>
            <Flow.Step ids={['factorTwoCode']}>{factorTwoCode}</Flow.Step>
            <Flow.Step ids={['factorTwoBackupCode']}>{factorTwoBackupCode}</Flow.Step>
            <Flow.Step ids={['factorTwoMethods']}>
              <SignInFactorTwoMethodsView {...factorTwoMethods} />
            </Flow.Step>
            <Flow.Step ids={['factorTwoHelp']}>
              <SignInFactorOneHelpView {...factorTwoHelp} />
            </Flow.Step>
            <Flow.Step ids={['resetPassword']}>{resetPassword}</Flow.Step>
            <Flow.Step ids={['resetPasswordSuccess']}>
              <SignInResetPasswordSuccessView />
            </Flow.Step>
            <Flow.Step ids={['taskChooseOrganization']}>{taskChooseOrganization}</Flow.Step>
            <Flow.Step ids={['taskResetPassword']}>{taskResetPassword}</Flow.Step>
            <Flow.Step ids={['taskSetupMfa']}>{taskSetupMfa}</Flow.Step>
            <Flow.Step ids={['loading']}>
              <AuthLoading messages={{ loading: m.loading }} />
            </Flow.Step>
          </>
        )}
      </Flow.Root>
    </Card.Root>
  );
}
