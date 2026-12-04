import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { useFlowAutoFocus } from '../../primitives/flow/flow-step-context';
import { VerificationActions } from './verification-actions';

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
  return (
    <>
      <Card.Header>
        <Card.Title>{messages.title}</Card.Title>
        <Card.Description>{messages.description}</Card.Description>
      </Card.Header>
      <VerificationActions
        primary={
          <Button
            ref={useFlowAutoFocus<HTMLButtonElement>()}
            type='button'
            onClick={onEmailSupport}
          >
            {messages.supportButton}
          </Button>
        }
        secondary={
          <Button
            type='button'
            variant='outline'
            color='neutral'
            onClick={onBack}
          >
            {messages.backButton}
          </Button>
        }
      />
    </>
  );
}
