import { ApplicationLogo } from '../../blocks/application-logo';
import { Card } from '../../components/card';
import { Flow } from '../../components/flow';
import type { SignInViewProps } from './sign-in.types';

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
        state={props}
      >
        {({ start, factorOne }) => (
          <>
            <Flow.Step ids={['start']}>{start}</Flow.Step>
            <Flow.Step ids={['factorOne']}>{factorOne}</Flow.Step>
          </>
        )}
      </Flow.Root>
    </Card.Root>
  );
}
