import type { HookDoc } from '../docs-schema';
import type { SolanaWalletsOptions } from './use-solana-wallets';

export default {
  name: 'useSolanaWallets',
  description:
    'Lists the installed Solana wallets that can sign in: those registered through the Wallet Standard with a `solana:` chain, `standard:connect` and `solana:signMessage`. Once `enabled`, it loads `@wallet-standard/core`, so the server render, the first client render and every render while it is not `enabled` return `loading`, then `ready` with each wallet’s `name` and `icon`, or `error` when the registry fails to load. The list follows wallets that register or unregister while it is enabled, and turning `enabled` off forgets it, so enabling it again starts from `loading`. Call it as `useSolanaWallets({ enabled })`.',
  useFor: [
    'a Solana wallet picker',
    'the installed Solana wallets a user can sign in or connect with',
    'a button that waits for the wallet list before it opens a picker',
  ],
  keywords: ['solana', 'wallet', 'web3', 'wallet standard', 'discovery', 'phantom'],
  practices: [
    {
      do: true,
      text: 'Enable it only while the picker shows. Loading the registry asks every installed wallet to register.',
    },
    { do: false, text: 'Read `@wallet-standard/core` in a feature. Use this hook instead.' },
  ],
  options: {
    enabled: {
      type: 'boolean',
      doc: 'Loads the registry and starts listing wallets. Until then it returns `loading` and touches nothing.',
    },
  },
  returns: {},
  exports: {
    loadSolanaWallets: {
      description:
        'Loads `@wallet-standard/core` once and resolves with the eligible wallets registered at that moment, or rejects when the registry fails to load. Await it in an action that opens a picker with the list in hand, then enable `useSolanaWallets` in the picker to follow wallets that register or unregister.',
    },
  },
  examples: [
    {
      title: 'A wallet picker',
      code: `
const discovery = useSolanaWallets({ enabled: isPickerOpen });
const wallets = discovery.status === 'ready' ? discovery.wallets : [];
`,
    },
  ],
} satisfies HookDoc<SolanaWalletsOptions, object>;
