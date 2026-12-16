import { ApplicationLogo } from '../../blocks/application-logo';
import { Card } from '../../components/card';
import { Flow } from '../../components/flow';
import type { SignInViewProps } from './sign-in.types';
import { SignInFactorOneHelpView, SignInFactorOneNoMethodsView } from './sign-in-factor-one/sign-in-factor-one-help';
import { SignInFactorOneMethodsView } from './sign-in-factor-one/sign-in-factor-one-methods';

export function SignInView(props: SignInViewProps) {
  const { applicationLogo, renderBranding } = props;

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
        {({ start, password, code, methods, help, noMethods }) => (
          <>
            <Flow.Step ids={['start']}>{start}</Flow.Step>
            <Flow.Step ids={['password']}>{password}</Flow.Step>
            <Flow.Step ids={['code']}>{code}</Flow.Step>
            <Flow.Step ids={['methods']}>
              <SignInFactorOneMethodsView {...methods} />
            </Flow.Step>
            <Flow.Step ids={['help']}>
              <SignInFactorOneHelpView {...help} />
            </Flow.Step>
            <Flow.Step ids={['noMethods']}>
              <SignInFactorOneNoMethodsView {...noMethods} />
            </Flow.Step>
          </>
        )}
      </Flow.Root>
    </Card.Root>
  );
}
