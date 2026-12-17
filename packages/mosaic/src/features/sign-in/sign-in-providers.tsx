import type { Ref } from 'react';

import { ProviderIcon } from '../../blocks/provider-icon';
import { ProviderButton, ProviderButtonGroup } from '../../components/provider-button';
import { fill, useMessages } from '../../localization';
import type { SignInProvidersViewProps } from './sign-in.types';

const NO_SPIN_DELAY = { delay: 0 };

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
          // A provider click always leaves the page, so there is no quick answer to spare a spinner, and the button
          // the return page mounts pending shows its spinner from the first paint.
          spinDelay={NO_SPIN_DELAY}
          onClick={() => onSelectProvider(provider.id)}
        />
      ))}
    </ProviderButtonGroup>
  );
}
