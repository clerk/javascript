import { useMergeRefs } from '@floating-ui/react';
import type { Ref } from 'react';

import { ApplicationLogo, type ApplicationLogoProps } from '../../../blocks/application-logo';
import { Button } from '../../../components/button';
import { Card } from '../../../components/card';
import { Text } from '../../../components/text';
import { useMessages } from '../../../localization';
import { useFlowAutoFocus } from '../../../primitives/flow/flow-step-context';
import type { SignUpRestrictedScreen } from '../sign-up.types';

interface SignUpRestrictedProps extends SignUpRestrictedScreen {
  waitlist: boolean;
  logo?: ApplicationLogoProps;
  focusRef?: Ref<HTMLElement>;
}

export function SignUpRestricted({
  waitlist,
  logo,
  globalErrorMessage,
  onEmailSupport,
  onJoinWaitlist,
  onSignIn,
  focusRef,
}: SignUpRestrictedProps) {
  const m = useMessages('signUp');
  const ref = useMergeRefs<HTMLElement>([focusRef, useFlowAutoFocus<HTMLButtonElement>()]);
  const copy = waitlist ? m.waitlist : m.restricted;
  const action = waitlist
    ? { label: m.waitlist.joinWaitlist, onClick: onJoinWaitlist }
    : { label: m.restricted.emailSupport, onClick: onEmailSupport };

  return (
    <>
      {logo ? <ApplicationLogo {...logo} /> : null}
      <Card.Header>
        <Card.Title>{copy.title}</Card.Title>
        <Card.Description>{copy.description}</Card.Description>
      </Card.Header>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {globalErrorMessage}
      </Card.Banner>
      {action.onClick ? (
        <Card.Actions>
          <Button
            ref={ref}
            type='button'
            onClick={action.onClick}
          >
            {action.label}
          </Button>
        </Card.Actions>
      ) : null}
      {onSignIn ? (
        <Card.Footer>
          <Text color='foreground-secondary'>
            {m.signInPrompt}{' '}
            <Button
              type='button'
              size='sm'
              variant='link'
              fullWidth={false}
              onClick={onSignIn}
            >
              {m.signInLink}
            </Button>
          </Text>
        </Card.Footer>
      ) : null}
    </>
  );
}
