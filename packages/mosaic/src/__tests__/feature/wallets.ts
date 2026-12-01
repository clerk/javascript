import type { WindowAppReadyEventAPI } from '@wallet-standard/core';

import type { renderWithClerk } from './render';

export function registerWallets(...wallets: Array<Parameters<WindowAppReadyEventAPI['register']>[0]>) {
  const unregister: Array<() => void> = [];
  const register = (api: WindowAppReadyEventAPI) => unregister.push(...wallets.map(wallet => api.register(wallet)));
  const onAppReady = (event: Event & { detail?: WindowAppReadyEventAPI }) => {
    if (event.detail) {
      register(event.detail);
    }
  };
  window.addEventListener('wallet-standard:app-ready', onAppReady);
  window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: register }));
  return () => {
    window.removeEventListener('wallet-standard:app-ready', onAppReady);
    unregister.forEach(remove => remove());
  };
}

export function stubEvmModules(clerk: Awaited<ReturnType<typeof renderWithClerk>>['clerk']) {
  Object.defineProperty(clerk, '__internal_moduleManager', {
    value: {
      import: (module: string) => {
        if (module === '@base-org/account') {
          return Promise.resolve({ createBaseAccountSDK: () => ({ getProvider: () => window.ethereum }) });
        }
        if (module === '@coinbase/wallet-sdk') {
          return Promise.resolve({ createCoinbaseWalletSDK: () => ({ getProvider: () => window.ethereum }) });
        }
        return Promise.resolve(undefined);
      },
    },
  });
}
