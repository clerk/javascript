import type { ComponentProps } from 'react';

import { Dialog } from '../../../components/dialog';
import { useSolanaWallets } from '../../../hooks/use-solana-wallets';
import { UserProfileSolanaWalletView } from './user-profile-solana-wallet.view';

type SolanaWalletContentProps = Omit<ComponentProps<typeof UserProfileSolanaWalletView>, 'discovery'>;

export function UserProfileSolanaWalletDialog({
  open,
  finalFocus,
  pendingWalletName,
  error,
  onOpenChange,
  onConnect,
}: SolanaWalletContentProps & {
  open: boolean;
  finalFocus?: ComponentProps<typeof Dialog.Popup>['finalFocus'];
  onOpenChange: (open: boolean) => void;
}) {
  const pending = pendingWalletName !== undefined;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={nextOpen => {
        if (!nextOpen && pending) {
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <Dialog.Popup
        variant='card'
        finalFocus={finalFocus}
      >
        <SolanaWalletContent
          pendingWalletName={pendingWalletName}
          error={error}
          onConnect={onConnect}
        />
      </Dialog.Popup>
    </Dialog.Root>
  );
}

function SolanaWalletContent(props: SolanaWalletContentProps) {
  const discovery = useSolanaWallets({ enabled: true });
  return (
    <UserProfileSolanaWalletView
      {...props}
      discovery={discovery}
    />
  );
}
