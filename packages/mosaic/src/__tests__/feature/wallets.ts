import type { WindowAppReadyEventAPI } from '@wallet-standard/core';
import { http, HttpResponse } from 'msw';

import { worker } from './fake-fapi';
import { web3Signature } from './fake-fapi/sign-up';
import type { renderWithClerk } from './render';

export const SOLANA_WALLET = 'So11111111111111111111111111111111111111112';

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

export function solanaWallet(
  name: string,
  {
    features = ['standard:connect', 'solana:signMessage'],
    chains = ['solana:mainnet'],
    sign,
  }: {
    features?: Array<'standard:connect' | 'solana:signMessage'>;
    chains?: Array<`${string}:${string}`>;
    sign?: () => Promise<never>;
  } = {},
) {
  const account = {
    address: SOLANA_WALLET,
    publicKey: new Uint8Array(32),
    chains,
    features: ['solana:signMessage' as const],
  };
  const connect = { version: '1.0.0' as const, connect: () => Promise.resolve({ accounts: [account] }) };
  const signMessage = {
    version: '1.0.0' as const,
    signMessage: ({ message }: { message: Uint8Array }) =>
      sign?.() ??
      Promise.resolve([
        { signature: new TextEncoder().encode(web3Signature(SOLANA_WALLET, new TextDecoder().decode(message))) },
      ]),
  };
  return {
    version: '1.0.0' as const,
    name,
    icon: 'data:image/svg+xml;base64,' as const,
    chains,
    accounts: [account],
    features: {
      ...(features.includes('standard:connect') ? { 'standard:connect': connect } : {}),
      ...(features.includes('solana:signMessage') ? { 'solana:signMessage': signMessage } : {}),
    },
  };
}

export function holdWalletRegistry() {
  const requests: string[] = [];
  let answer: (response: Response | undefined) => void = () => {};
  const gate = new Promise<Response | undefined>(resolve => {
    answer = resolve;
  });
  worker.use(
    http.get(/@wallet-standard_core\.js/, ({ request }) => {
      requests.push(request.url);
      return gate;
    }),
  );
  return { requests, release: () => answer(undefined), fail: () => answer(HttpResponse.error()) };
}
