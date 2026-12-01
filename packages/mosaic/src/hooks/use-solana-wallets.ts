import type { Wallets } from '@wallet-standard/core';
import { useEffect, useState } from 'react';

export type InstalledSolanaWallet = { name: string; icon: string };

export type SolanaWalletDiscovery =
  | { status: 'loading' }
  | { status: 'ready'; wallets: readonly InstalledSolanaWallet[] }
  | { status: 'error' };

function isSolanaSignInWallet(wallet: {
  chains: readonly string[];
  features: Readonly<Record<string, unknown>>;
}): boolean {
  return (
    wallet.chains.some(chain => chain.startsWith('solana:')) &&
    'standard:connect' in wallet.features &&
    'solana:signMessage' in wallet.features
  );
}

function solanaWalletsIn(registry: Wallets) {
  return registry
    .get()
    .filter(isSolanaSignInWallet)
    .map(({ name, icon }) => ({ name, icon }));
}

export async function loadSolanaWallets(): Promise<readonly InstalledSolanaWallet[]> {
  const { getWallets } = await import('@wallet-standard/core');
  return solanaWalletsIn(getWallets());
}

const LOADING: SolanaWalletDiscovery = { status: 'loading' };

export interface SolanaWalletsOptions {
  enabled: boolean;
}

export function useSolanaWallets({ enabled }: SolanaWalletsOptions): SolanaWalletDiscovery {
  const [discovery, setDiscovery] = useState<SolanaWalletDiscovery>(LOADING);
  useEffect(() => {
    if (!enabled) {
      return;
    }
    let disposed = false;
    let unsubscribe: (() => void) | undefined;

    void import('@wallet-standard/core')
      .then(({ getWallets }) => {
        if (disposed) {
          return;
        }

        const registry = getWallets();
        const update = () => {
          setDiscovery({ status: 'ready', wallets: solanaWalletsIn(registry) });
        };
        const offRegister = registry.on('register', update);
        const offUnregister = registry.on('unregister', update);
        unsubscribe = () => {
          offRegister();
          offUnregister();
        };
        update();
      })
      .catch(() => {
        if (disposed) {
          return;
        }
        setDiscovery({ status: 'error' });
      });

    return () => {
      disposed = true;
      unsubscribe?.();
      setDiscovery(LOADING);
    };
  }, [enabled]);

  return enabled ? discovery : LOADING;
}
