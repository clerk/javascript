import { useMergeRefs } from '@floating-ui/react';
import type { Ref } from 'react';

import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { Text } from '../../components/text';
import { useFlowAutoFocus } from '../../primitives/flow/flow-step-context';
import type { VerificationCodeResend } from '../verification';
import { AuthIdentityPreview } from './auth-identity-preview';

export interface AuthEmailLinkMessages {
  title: string;
  description: string;
  editIdentifier: string;
  secondaryActionLabel: string;
}

interface AuthEmailLinkProps {
  messages: AuthEmailLinkMessages;
  identifier: string;
  onEditIdentifier?: () => void;
  globalErrorMessage?: string;
  isPending: boolean;
  resend?: VerificationCodeResend;
  onCancel?: () => void;
  focusRef?: Ref<HTMLElement>;
  notice?: string;
}

export function AuthEmailLink({
  messages,
  identifier,
  onEditIdentifier,
  globalErrorMessage,
  isPending,
  resend,
  onCancel,
  focusRef,
  notice,
}: AuthEmailLinkProps) {
  const ref = useMergeRefs<HTMLElement>([focusRef, useFlowAutoFocus<HTMLButtonElement>()]);

  return (
    <>
      <Card.Header>
        <Card.Title>{messages.title}</Card.Title>
        <Card.Description>{messages.description}</Card.Description>
        <AuthIdentityPreview
          identifier={identifier}
          editLabel={messages.editIdentifier}
          disabled={isPending}
          onEdit={onEditIdentifier}
        />
      </Card.Header>
      <Card.Banner color='warning'>{notice}</Card.Banner>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {globalErrorMessage}
      </Card.Banner>
      {onCancel ? (
        <Card.Actions>
          <Button
            ref={ref}
            type='button'
            variant='outline'
            color='neutral'
            disabled={isPending}
            onClick={onCancel}
          >
            {messages.secondaryActionLabel}
          </Button>
        </Card.Actions>
      ) : null}
      {resend ? (
        <Card.Footer>
          <Text>
            {resend.text}{' '}
            <Button
              ref={onCancel ? undefined : ref}
              type='button'
              size='sm'
              color='neutral'
              variant='link'
              disabled={resend.disabled || isPending}
              onClick={resend.onClick}
            >
              {resend.label}
            </Button>
          </Text>
        </Card.Footer>
      ) : null}
    </>
  );
}
