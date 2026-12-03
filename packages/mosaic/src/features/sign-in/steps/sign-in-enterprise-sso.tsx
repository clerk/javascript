import { useMergeRefs } from '@floating-ui/react';
import type { Ref } from 'react';

import { ApplicationLogo, type ApplicationLogoProps } from '../../../blocks/application-logo';
import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { fill, useMessages } from '../../../localization';
import { useFlowAutoFocus } from '../../../primitives/flow/flow-step-context';

interface SignInEnterpriseSsoProps {
  applicationName: string;
  logo?: ApplicationLogoProps;
  globalErrorMessage?: string;
  isPending: boolean;
  onSubmit: () => void;
  onCancel?: () => void;
  focusRef?: Ref<HTMLElement>;
}

export function SignInEnterpriseSso({
  applicationName,
  logo,
  globalErrorMessage,
  isPending,
  onSubmit,
  onCancel,
  focusRef,
}: SignInEnterpriseSsoProps) {
  const m = useMessages('signIn');
  const ref = useMergeRefs<HTMLElement>([focusRef, useFlowAutoFocus<HTMLButtonElement>()]);

  return (
    <>
      {logo ? <ApplicationLogo {...logo} /> : null}
      <Card.Header>
        <Card.Title>{fill(m.start.title, { applicationName })}</Card.Title>
        <Card.Description>{m.start.description}</Card.Description>
      </Card.Header>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {globalErrorMessage}
      </Card.Banner>
      <Card.Actions>
        <SubmitButton
          ref={ref}
          type='button'
          isPending={isPending}
          pendingLabel={m.enterpriseSso.pending}
          onClick={onSubmit}
        >
          {m.enterpriseSso.continue}
        </SubmitButton>
      </Card.Actions>
      {onCancel ? (
        <Card.Footer>
          <Button
            type='button'
            size='sm'
            variant='link'
            color='neutral'
            fullWidth={false}
            disabled={isPending}
            onClick={onCancel}
          >
            {m.enterpriseSso.bypass}
          </Button>
        </Card.Footer>
      ) : null}
    </>
  );
}
