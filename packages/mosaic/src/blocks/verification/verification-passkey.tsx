import { useMergeRefs } from '@floating-ui/react';
import type { ReactNode, Ref } from 'react';
import { useContext } from 'react';

import { Button, SubmitButton } from '../../components/button';
import { Card } from '../../components/card';
import { InternalCardContext } from '../../components/card/card.context';
import { useFlowAutoFocus } from '../../primitives/flow/flow-step-context';

interface VerificationPasskeyMessages {
  title: string;
  description: string;
  secondaryActionLabel: string;
  primaryActionLabel: string;
  pendingLabel: string;
}

interface VerificationPasskeyProps {
  messages: VerificationPasskeyMessages;
  identity?: ReactNode;
  errorMessage?: string;
  isPending?: boolean;
  onSubmit: () => void;
  onCancel?: () => void;
  focusRef?: Ref<HTMLElement>;
}

export function VerificationPasskey({
  messages,
  identity,
  errorMessage,
  isPending = false,
  onSubmit,
  onCancel,
  focusRef,
}: VerificationPasskeyProps) {
  // Stacked, the primary goes first. In a row it goes last, as in every Mosaic dialog.
  const primaryFirst = useContext(InternalCardContext)?.actionsLayout === 'column';
  const primary = (
    <SubmitButton
      ref={useMergeRefs<HTMLElement>([focusRef, useFlowAutoFocus<HTMLButtonElement>()])}
      type='button'
      isPending={isPending}
      pendingLabel={messages.pendingLabel}
      onClick={onSubmit}
    >
      {messages.primaryActionLabel}
    </SubmitButton>
  );
  const cancel = onCancel ? (
    <Button
      type='button'
      variant='outline'
      color='neutral'
      disabled={isPending}
      onClick={onCancel}
    >
      {messages.secondaryActionLabel}
    </Button>
  ) : null;

  return (
    <>
      <Card.Header>
        <Card.Title>{messages.title}</Card.Title>
        <Card.Description>{messages.description}</Card.Description>
        {identity}
      </Card.Header>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {errorMessage}
      </Card.Banner>
      <Card.Actions>
        {primaryFirst ? primary : cancel}
        {primaryFirst ? cancel : primary}
      </Card.Actions>
    </>
  );
}
