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
}: SignInProvidersViewProps) {
  const m = useMessages('signIn');

  return (
    <ProviderButtonGroup disabled={isDisabled}>
      {providers.map(provider => (
        <ProviderButton
          key={provider.id}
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
