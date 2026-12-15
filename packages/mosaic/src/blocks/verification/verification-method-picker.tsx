import { useMergeRefs } from '@floating-ui/react';
import type { Ref } from 'react';

import { Button } from '../../components/button';
import { Card } from '../../components/card';
import type { IconProps } from '../../components/icon';
import { Icon, IconFrame } from '../../components/icon';
import { Item } from '../../components/item';
import { Separator } from '../../components/separator';
import { Spinner } from '../../components/spinner';
import { Text } from '../../components/text';
import { ChevronRight } from '../../icons/glyphs/chevron-right';
import { useFlowAutoFocus } from '../../primitives/flow/flow-step-context';
import { rtl } from '../../styles/rtl.styles';
import { styles } from './verification.styles';

interface VerificationMethod {
  id: string;
  label: string;
  description?: string;
  icon: IconProps['glyph'];
}

export interface VerificationMethodPickerMessages {
  title: string;
  description?: string;
  backButton: string;
  helpText: string;
  helpButton: string;
}

/** An action drawn above the methods, such as resetting a forgotten password, with the label of the divider under it. */
interface VerificationMethodPickerLead {
  label: string;
  dividerLabel: string;
  onClick: () => void;
}

interface VerificationMethodPickerProps {
  messages: VerificationMethodPickerMessages;
  lead?: VerificationMethodPickerLead;
  methods: readonly VerificationMethod[];
  globalErrorMessage?: string;
  pendingMethodId?: string;
  onSelect: (methodId: string) => void;
  onHelp: () => void;
  onBack?: () => void;
  focusRef?: Ref<HTMLElement>;
}

export function VerificationMethodPicker({
  messages,
  lead,
  methods,
  globalErrorMessage,
  pendingMethodId,
  onSelect,
  onHelp,
  onBack,
  focusRef,
}: VerificationMethodPickerProps) {
  const firstRef = useMergeRefs<HTMLElement>([focusRef, useFlowAutoFocus<HTMLElement>()]);
  const isDisabled = Boolean(pendingMethodId);

  return (
    <>
      <Card.Header>
        <Card.Title>{messages.title}</Card.Title>
        {messages.description ? <Card.Description>{messages.description}</Card.Description> : null}
      </Card.Header>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {globalErrorMessage}
      </Card.Banner>
      <Card.Content>
        {lead ? (
          <>
            <Button
              ref={firstRef}
              type='button'
              fullWidth
              disabled={isDisabled}
              onClick={lead.onClick}
            >
              {lead.label}
            </Button>
            {methods.length > 0 ? <Separator>{lead.dividerLabel}</Separator> : null}
          </>
        ) : null}
        <Item.Group>
          {methods.map((method, index) => {
            const isPending = pendingMethodId === method.id;
            return (
              <Item.Root
                key={method.id}
                ref={index === 0 && !lead ? firstRef : undefined}
                render={
                  <button
                    type='button'
                    disabled={isDisabled}
                    onClick={() => onSelect(method.id)}
                  />
                }
              >
                <Item.Media>
                  <IconFrame
                    filled
                    bordered={false}
                  >
                    <Icon glyph={method.icon} />
                  </IconFrame>
                </Item.Media>
                <Item.Content>
                  <Item.Label>{method.label}</Item.Label>
                  {method.description ? <Item.Description>{method.description}</Item.Description> : null}
                </Item.Content>
                <Item.Actions>
                  {isPending ? (
                    <Spinner size='sm' />
                  ) : (
                    <Icon
                      glyph={ChevronRight}
                      xstyle={rtl.mirror}
                    />
                  )}
                </Item.Actions>
              </Item.Root>
            );
          })}
        </Item.Group>
      </Card.Content>
      {onBack ? (
        <Card.Actions>
          <Button
            type='button'
            color='neutral'
            variant='outline'
            disabled={isDisabled}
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
            disabled={isDisabled}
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
