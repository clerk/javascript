import { useMergeRefs } from '@floating-ui/react';
import type { Ref } from 'react';

import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { Text } from '../../components/text';
import { useFlowAutoFocus } from '../../primitives/flow/flow-step-context';
import { styles } from './verification.styles';
import type { VerificationMethod } from './verification-method-list';
import { VerificationMethodList } from './verification-method-list';

export interface VerificationMethodPickerMessages {
  title: string;
  description: string;
  backButton: string;
  helpText: string;
  helpButton: string;
}

interface VerificationMethodPickerProps {
  messages: VerificationMethodPickerMessages;
  methods: readonly VerificationMethod[];
  pendingMethodId?: string;
  onSelect: (methodId: string) => void;
  onHelp: () => void;
  onBack?: () => void;
  focusRef?: Ref<HTMLElement>;
}

export function VerificationMethodPicker({
  messages,
  methods,
  pendingMethodId,
  onSelect,
  onHelp,
  onBack,
  focusRef,
}: VerificationMethodPickerProps) {
  const firstMethodRef = useMergeRefs<HTMLElement>([focusRef, useFlowAutoFocus<HTMLDivElement>()]);

  return (
    <>
      <Card.Header>
        <Card.Title>{messages.title}</Card.Title>
        <Card.Description>{messages.description}</Card.Description>
      </Card.Header>
      <Card.Content>
        <VerificationMethodList
          methods={methods}
          pendingMethodId={pendingMethodId}
          disabled={Boolean(pendingMethodId)}
          onSelect={onSelect}
          firstMethodRef={firstMethodRef}
        />
      </Card.Content>
      {onBack ? (
        <Card.Actions>
          <Button
            type='button'
            color='neutral'
            variant='ghost'
            disabled={Boolean(pendingMethodId)}
            onClick={onBack}
          >
            {messages.backButton}
          </Button>
        </Card.Actions>
      ) : null}
      <Card.Footer xstyle={styles.footer}>
        <Text>
          {messages.helpText}{' '}
          <Button
            type='button'
            size='sm'
            color='neutral'
            variant='link'
            disabled={Boolean(pendingMethodId)}
            onClick={() => {
              if (!pendingMethodId) {
                onHelp();
              }
            }}
          >
            {messages.helpButton}
          </Button>
        </Text>
      </Card.Footer>
    </>
  );
}
