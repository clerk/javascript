import type { HookDoc } from '../docs-schema';

export default {
  name: 'useSolanaWallets',
  description:
    'Lists the installed Solana wallets that can sign in: those registered through the Wallet Standard with a `solana:` chain, `standard:connect` and `solana:signMessage`. It loads `@wallet-standard/core` after mount, so the server render and the first client render return `loading`, then `ready` with each wallet’s `name` and `icon`, or `error` when the registry fails to load. The list follows wallets that register or unregister while the caller is mounted. Call it as `useSolanaWallets()`.',
  useFor: ['a Solana wallet picker', 'the installed Solana wallets a user can sign in or connect with'],
  keywords: ['solana', 'wallet', 'web3', 'wallet standard', 'discovery', 'phantom'],
  practices: [
    {
      do: true,
      text: 'Call it in a component that mounts only while the picker shows. Mounting it asks every installed wallet to register.',
    },
    { do: false, text: 'Read `@wallet-standard/core` in a feature. Use this hook instead.' },
  ],
  returns: {},
  examples: [
    {
      title: 'A wallet picker',
      code: `
const discovery = useSolanaWallets();
const wallets = discovery.status === 'ready' ? discovery.wallets : [];
`,
    },
  ],
} satisfies HookDoc<undefined, object>;
