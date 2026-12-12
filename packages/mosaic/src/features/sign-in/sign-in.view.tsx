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
        direction={props.direction}
        state={props}
      >
        {({ start, factorOnePassword, factorOneCode, factorOneMethods, factorOneHelp, factorOneNoMethods }) => (
          <>
            <Flow.Step ids={['start']}>{start}</Flow.Step>
            <Flow.Step ids={['factorOnePassword']}>{factorOnePassword}</Flow.Step>
            <Flow.Step ids={['factorOneCode']}>{factorOneCode}</Flow.Step>
            <Flow.Step ids={['factorOneMethods']}>{factorOneMethods}</Flow.Step>
            <Flow.Step ids={['factorOneHelp']}>{factorOneHelp}</Flow.Step>
            <Flow.Step ids={['factorOneNoMethods']}>{factorOneNoMethods}</Flow.Step>
          </>
        )}
      </Flow.Root>
    </Card.Root>
  );
}
