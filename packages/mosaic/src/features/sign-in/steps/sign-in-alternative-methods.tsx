import { useMergeRefs } from '@floating-ui/react';
import * as stylex from '@stylexjs/stylex';
import type { Ref } from 'react';

import type { VerificationMethod } from '../../../blocks/verification';
import { VerificationMethodList } from '../../../blocks/verification';
import { Button } from '../../../components/button';
import { Card } from '../../../components/card';
import { ProviderButton, ProviderButtonGroup } from '../../../components/provider-button';
import { Text } from '../../../components/text';
import { fill, useMessages } from '../../../localization';
import { useFlowAutoFocus } from '../../../primitives/flow/flow-step-context';
import { styles } from '../sign-in.styles';
import type { SignInProvider } from '../sign-in.types';

interface SignInAlternativeMethodsProps {
  title: string;
  description: string;
  methods: readonly VerificationMethod[];
  pendingMethodId?: string;
  onSelectMethod: (id: string) => void;
  socialProviders: readonly SignInProvider[];
  pendingProviderId?: string;
  onSelectProvider: (id: string) => void;
  isDisabled: boolean;
  globalErrorMessage?: string;
  onBack?: () => void;
  onShowHelp: () => void;
  focusRef?: Ref<HTMLElement>;
}

export function SignInAlternativeMethods({
  title,
  description,
  methods,
  pendingMethodId,
  onSelectMethod,
  socialProviders,
  pendingProviderId,
  onSelectProvider,
  isDisabled,
  globalErrorMessage,
  onBack,
  onShowHelp,
  focusRef,
}: SignInAlternativeMethodsProps) {
  const m = useMessages('signIn');
  const firstMethodRef = useMergeRefs<HTMLElement>([focusRef, useFlowAutoFocus<HTMLButtonElement>()]);

  return (
    <>
      <Card.Header>
        <Card.Title>{title}</Card.Title>
        <Card.Description>{description}</Card.Description>
      </Card.Header>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {globalErrorMessage}
      </Card.Banner>
      <Card.Content>
        <div {...stylex.props(styles.buttonStack)}>
          {socialProviders.length > 0 ? (
            <ProviderButtonGroup disabled={isDisabled}>
              {socialProviders.map(provider => (
                <ProviderButton
                  key={provider.id}
                  icon={
                    <img
                      src={provider.iconUrl}
                      alt=''
                      {...stylex.props(styles.providerIcon)}
                    />
                  }
                  longLabel={fill(m.start.socialButton, { provider: provider.name })}
                  shortLabel={provider.name}
                  isPending={pendingProviderId === provider.id}
                  pendingLabel={m.verifying}
                  onClick={() => onSelectProvider(provider.id)}
                />
              ))}
            </ProviderButtonGroup>
          ) : null}
          <VerificationMethodList
            methods={methods}
            pendingMethodId={pendingMethodId}
            pendingLabel={m.verifying}
            disabled={isDisabled}
            onSelect={onSelectMethod}
            firstMethodRef={firstMethodRef}
          />
        </div>
      </Card.Content>
      {onBack ? (
        <Card.Actions>
          <Button
            type='button'
            variant='ghost'
            color='neutral'
            disabled={isDisabled}
            onClick={onBack}
          >
            {m.back}
          </Button>
        </Card.Actions>
      ) : null}
      <Card.Footer>
        <Text>
          {m.alternativeMethods.helpPrompt}{' '}
          <Button
            type='button'
            size='sm'
            variant='link'
            color='neutral'
            disabled={isDisabled}
            onClick={onShowHelp}
          >
            {m.alternativeMethods.helpLink}
          </Button>
        </Text>
      </Card.Footer>
    </>
  );
}
