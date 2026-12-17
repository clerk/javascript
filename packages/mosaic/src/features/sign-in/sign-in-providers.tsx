import type { Ref } from 'react';

import { ProviderIcon } from '../../blocks/provider-icon';
import { ProviderButton, ProviderButtonGroup } from '../../components/provider-button';
import { fill, useMessages } from '../../localization';
import type { SignInProvidersViewProps } from './sign-in.types';

/** The instance's social providers as buttons, drawn on start and above the methods of factor-one's lists. */
export function SignInProviders({
  providers,
  pendingProviderId,
  isDisabled,
  onSelectProvider,
  focusRef,
}: SignInProvidersViewProps & { focusRef?: Ref<HTMLButtonElement> }) {
  const m = useMessages('signIn');

  return (
    <ProviderButtonGroup disabled={isDisabled}>
      {providers.map((provider, index) => (
        <ProviderButton
          key={provider.id}
          ref={index === 0 ? focusRef : undefined}
          icon={<ProviderIcon {...provider} />}
          longLabel={fill(m.start.socialButton, { provider: provider.name })}
          shortLabel={provider.name}
          isPending={pendingProviderId === provider.id}
          pendingLabel={m.verifying}
          onClick={() => onSelectProvider(provider.id)}
        />
      ))}
    </ProviderButtonGroup>
  );
}
