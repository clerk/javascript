import * as stylex from '@stylexjs/stylex';
import type { Ref } from 'react';

import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { Spinner } from '../../components/spinner';
import { useSpinDelay } from '../../hooks/use-spin-delay';
import { useFlowAutoFocus } from '../../primitives/flow/flow-step-context';
import { styles } from './auth.styles';

export interface AuthProtectCheckMessages {
  title: string;
  description: string;
  retry: string;
  loading: string;
}

interface AuthProtectCheckProps {
  messages: AuthProtectCheckMessages;
  challenge: boolean;
  globalErrorMessage?: string;
  isPending: boolean;
  containerRef?: Ref<HTMLDivElement>;
  onRetry?: () => void;
}

export function AuthProtectCheck({
  messages,
  challenge,
  globalErrorMessage,
  isPending,
  containerRef,
  onRetry,
}: AuthProtectCheckProps) {
  const retryRef = useFlowAutoFocus<HTMLButtonElement>();
  const spinning = useSpinDelay(isPending ? true : null, { delay: 300 });
  const showSpinner = spinning && !globalErrorMessage && !challenge;

  return (
    <>
      <Card.Header>
        <Card.Title>{messages.title}</Card.Title>
        <Card.Description>{messages.description}</Card.Description>
      </Card.Header>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {globalErrorMessage}
      </Card.Banner>
      <Card.Content xstyle={[styles.protectCheck, !challenge && !showSpinner && styles.protectCheckIdle]}>
        <div
          ref={containerRef}
          id='clerk-protect-check'
          aria-busy={isPending}
          {...stylex.props(styles.protectCheckContainer, !challenge && styles.protectCheckContainerEmpty)}
        />
        {showSpinner ? <Spinner label={messages.loading} /> : null}
      </Card.Content>
      {globalErrorMessage && onRetry ? (
        <Card.Actions>
          <Button
            ref={retryRef}
            type='button'
            onClick={onRetry}
          >
            {messages.retry}
          </Button>
        </Card.Actions>
      ) : null}
    </>
  );
}
