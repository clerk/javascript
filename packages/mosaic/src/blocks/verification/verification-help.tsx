import { useContext } from 'react';

import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { InternalCardContext } from '../../components/card/card.context';
import { useFlowAutoFocus } from '../../primitives/flow/flow-step-context';

export interface VerificationHelpMessages {
  title: string;
  description: string;
  backButton: string;
  supportButton: string;
}

interface VerificationHelpProps {
  messages: VerificationHelpMessages;
  onEmailSupport: () => void;
  onBack: () => void;
}

export function VerificationHelp({ messages, onEmailSupport, onBack }: VerificationHelpProps) {
  // Stacked, the primary goes first. In a row it goes last, as in every Mosaic dialog.
  const primaryFirst = useContext(InternalCardContext)?.actionsLayout === 'column';
  const primary = (
    <Button
      ref={useFlowAutoFocus<HTMLButtonElement>()}
      type='button'
      onClick={onEmailSupport}
    >
      {messages.supportButton}
    </Button>
  );
  const back = (
    <Button
      type='button'
      variant='outline'
      color='neutral'
      onClick={onBack}
    >
      {messages.backButton}
    </Button>
  );

  return (
    <>
      <Card.Header>
        <Card.Title>{messages.title}</Card.Title>
        <Card.Description>{messages.description}</Card.Description>
      </Card.Header>
      <Card.Actions>
        {primaryFirst ? primary : back}
        {primaryFirst ? back : primary}
      </Card.Actions>
    </>
  );
}
