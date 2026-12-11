import { useClerk } from '@clerk/shared/react';

import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import type { SignInWithMetamaskButtonProps } from './sign-in-with-metamask-button.types';

export type SignInWithMetamaskButtonOptions = Pick<SignInWithMetamaskButtonProps, 'redirectUrl'>;

export type SignInWithMetamaskButtonModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | { status: 'ready'; onSignIn: () => Promise<unknown> };

export function useSignInWithMetamaskButtonModel({
  redirectUrl,
}: SignInWithMetamaskButtonOptions): SignInWithMetamaskButtonModel {
  const clerk = useClerk();
  const environment = useMosaicEnvironment();

  if (!clerk.loaded || !environment) {
    return { status: 'loading' };
  }

  if (!environment.userSettings.web3FirstFactors.includes('web3_metamask_signature')) {
    return { status: 'hidden' };
  }

  return { status: 'ready', onSignIn: () => clerk.authenticateWithMetamask({ redirectUrl }) };
}
