import { useMergeRefs } from '@floating-ui/react';
import { AuthProviderIcon } from './auth-provider-icon';
import type { Ref } from 'react';

import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { ProviderButton, ProviderButtonGroup } from '../../components/provider-button';
import { useFlowAutoFocus } from '../../primitives/flow/flow-step-context';
import { ApplicationLogo, type ApplicationLogoProps } from '../application-logo';
import type { AuthProvider } from './auth.types';

export interface AuthEnterpriseConnectionsMessages {
  title: string;
  description: string;
  pendingLabel: string;
  secondaryActionLabel?: string;
}

interface AuthEnterpriseConnectionsProps {
  messages: AuthEnterpriseConnectionsMessages;
  logo?: ApplicationLogoProps;
  connections: readonly AuthProvider[];
  globalErrorMessage?: string;
  pendingConnectionId?: string;
  onSelectConnection: (id: string) => void;
  onCancel?: () => void;
  focusRef?: Ref<HTMLElement>;
}

export function AuthEnterpriseConnections({
  messages,
  logo,
  connections,
  globalErrorMessage,
  pendingConnectionId,
  onSelectConnection,
  onCancel,
  focusRef,
}: AuthEnterpriseConnectionsProps) {
  const firstRef = useMergeRefs<HTMLElement>([focusRef, useFlowAutoFocus<HTMLButtonElement>()]);
  const pending = Boolean(pendingConnectionId);

  return (
    <>
      {logo ? <ApplicationLogo {...logo} /> : null}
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
      <Card.Content>
        <ProviderButtonGroup
          layout='stacked'
          disabled={pending}
        >
          {connections.map((connection, index) => (
            <ProviderButton
              key={connection.id}
              ref={index === 0 ? firstRef : undefined}
              icon={<AuthProviderIcon provider={connection} />}
              longLabel={connection.name}
              shortLabel={connection.name}
              isPending={pendingConnectionId === connection.id}
              pendingLabel={messages.pendingLabel}
              onClick={() => onSelectConnection(connection.id)}
            />
          ))}
        </ProviderButtonGroup>
      </Card.Content>
      {onCancel ? (
        <Card.Footer>
          <Button
            type='button'
            size='sm'
            variant='link'
            color='neutral'
            disabled={pending}
            onClick={onCancel}
          >
            {messages.secondaryActionLabel}
          </Button>
        </Card.Footer>
      ) : null}
    </>
  );
}
