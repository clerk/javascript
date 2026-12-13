import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { deferred } from '../../../__tests__/async';
import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { type FakeFapiSeed, holdRequests, serveFapi, worker } from '../../../__tests__/feature/fake-fapi';
import { web3Signature } from '../../../__tests__/feature/fake-fapi/sign-up';
import { fapiClient, fapiSignUp } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { registerWallets, SOLANA_WALLET, solanaWallet, stubEvmModules } from '../../../__tests__/feature/wallets';
import { SignUp } from '../sign-up';
import {
  continueButton,
  EMAIL,
  emailField,
  PASSWORD,
  passwordField,
  RouteProbe,
  watchFor,
  web3Environment,
} from './sign-up.fixtures';

const WALLET = '0x52908400098527886E0F7030069857D2E4169EE7';
const NO_SOLANA_WALLET = 'No Solana Web3 wallets detected.';
const MISSING_WALLET = 'A Web3 Wallet extension cannot be found. Please install one to continue.';
const REJECTED = 'You have rejected the signature request. Please try again to continue.';
const GENERIC = 'Something went wrong. Please try again.';
const ACTIVATION_ERROR = 'The session could not be activated.';

const GOOGLE = {
  enabled: true,
  required: false,
  authenticatable: true,
  strategy: 'oauth_google' as const,
  name: 'Google',
  logo_url: null,
};

afterEach(() => {
  window.history.replaceState(null, '', window.location.pathname);
});

function fromHex(hex: string): string {
  return (hex.slice(2).match(/../g) ?? []).map(byte => String.fromCharCode(parseInt(byte, 16))).join('');
}

function installWallet({
  address = WALLET,
  sign,
}: { address?: string; sign?: (message: string, account: string) => Promise<string> } = {}) {
  const request = vi.fn(({ method, params = [] }: { method: string; params?: string[] }) => {
    if (method === 'eth_requestAccounts') {
      return Promise.resolve([address]);
    }
    const [hex = '', account = ''] = params;
    return sign ? sign(fromHex(hex), account) : Promise.resolve(web3Signature(account, fromHex(hex)));
  });
  vi.stubGlobal('ethereum', { request });
  return request;
}

function recordAuthRequests() {
  const requests: string[] = [];
  const onRequest = ({ request }: { request: Request }) => {
    const { pathname } = new URL(request.url);
    if (pathname.includes('/client/sign_')) {
      requests.push(`${request.method} ${pathname.replace(/\/(sua|sia)_[^/]+/, '/:id')}`);
    }
  };
  worker.events.on('request:start', onRequest);
  onTestFinished(() => worker.events.removeListener('request:start', onRequest));
  return requests;
}

async function renderWeb3SignUp(
  seed: FakeFapiSeed = {},
  options?: NonNullable<Parameters<typeof renderWithClerk>[1]>['loadOptions'],
) {
  const fapi = serveFapi({ environment: web3Environment(), ...seed });
  const view = await renderWithClerk(<SignUp />, {
    loadOptions: { signUpFallbackRedirectUrl: '/welcome', ...options },
  });
  stubEvmModules(view.clerk);
  const user = userEvent.setup();
  return { ...view, fapi, user };
}

const walletButton = (name: string | RegExp) => screen.findByRole('button', { name });

const watchForStartOver = () => watchFor(() => screen.queryByRole('button', { name: 'Start over' }) !== null);

describe('the wallet buttons on the start screen', () => {
  it('shows a button per web3 first factor in the order the instance lists them, after the social providers and before the other phone channels', async () => {
    serveFapi({
      environment: web3Environment(['web3_okx_wallet_signature', 'web3_metamask_signature'], {
        attributes: {
          phone_number: {
            enabled: true,
            required: false,
            verifications: ['phone_code'],
            used_for_first_factor: true,
            first_factors: ['phone_code'],
            verify_at_sign_up: true,
            channels: ['sms', 'whatsapp'],
          },
        },
        user_settings: { social: { oauth_google: GOOGLE } },
      }),
    });
    await renderWithClerk(<SignUp />);

    await walletButton(/MetaMask/);
    const providers = screen
      .getAllByRole('button', { name: /Google|MetaMask|OKX Wallet|WhatsApp/ })
      .map(button => button.textContent);

    expect(providers).toEqual([
      expect.stringContaining('Google'),
      expect.stringContaining('OKX Wallet'),
      expect.stringContaining('MetaMask'),
      expect.stringContaining('WhatsApp'),
    ]);
  });

  it('shows no wallet buttons while the user is signing up from an invitation, on start or continue', async () => {
    window.history.replaceState(null, '', `${window.location.pathname}?__clerk_ticket=tkt_wallet`);
    serveFapi({
      environment: web3Environment(['web3_metamask_signature'], {
        attributes: {
          email_address: { required: true },
          password: { required: true },
          web3_wallet: { required: false },
        },
      }),
      signUp: { tickets: { tkt_wallet: { emailAddress: EMAIL } } },
    });
    await renderWithClerk(
      <>
        <SignUp />
        <RouteProbe />
      </>,
    );
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /MetaMask/ })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Open the start route' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(emailField()).toHaveValue(EMAIL);
    expect(screen.queryByRole('button', { name: /MetaMask/ })).toBeNull();
  });
});

describe('signing up with an Ethereum wallet', () => {
  it.each([
    ['MetaMask', 'web3_metamask_signature'],
    ['Coinbase Wallet', 'web3_coinbase_wallet_signature'],
    ['OKX Wallet', 'web3_okx_wallet_signature'],
    ['Base', 'web3_base_signature'],
  ] as const)(
    'signs up a new %s wallet by signing the message Clerk issued, then leaves for the after sign-up URL',
    async (name, strategy) => {
      const wallet = installWallet();
      const requests = recordAuthRequests();
      const { fapi, user, navigate, clerk } = await renderWeb3SignUp({ environment: web3Environment([strategy]) });

      await user.click(await walletButton(new RegExp(name)));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      expect(requests).toEqual([
        'POST /v1/client/sign_ins',
        'POST /v1/client/sign_ups',
        'POST /v1/client/sign_ups/:id/prepare_verification',
        'POST /v1/client/sign_ups/:id/attempt_verification',
      ]);
      expect(fapi.signUp.creations[0].get('web3_wallet')).toBe(WALLET);
      expect(fapi.signUp.preparations).toEqual([strategy]);
      const signed = wallet.mock.calls.find(([call]) => call.method === 'personal_sign')?.[0].params ?? [];
      expect(fromHex(signed[0] ?? '')).toBe(`Sign in as ${WALLET.toLowerCase()}\nNonce: nonce_1`);
      expect(fapi.client.sessions).toHaveLength(1);
      expect(fapi.client.sessions[0].user.web3_wallets.map(({ web3_wallet }) => web3_wallet)).toEqual([
        WALLET.toLowerCase(),
      ]);
      expect(clerk.session?.id).toBe(fapi.client.sessions[0].id);
    },
  );

  it('asks for the username the instance still needs, without a password, and then finishes', async () => {
    installWallet();
    const { fapi, user, navigate } = await renderWeb3SignUp({
      environment: web3Environment(['web3_metamask_signature'], {
        attributes: { username: { enabled: true, required: true }, password: { enabled: true, required: true } },
      }),
    });

    const continueAskedForPassword = watchFor(
      () =>
        screen
          .queryByRole('heading', { name: 'Fill in missing fields' })
          ?.closest('[data-step]')
          ?.querySelector('input[type="password"]') != null,
    );
    await user.click(await walletButton(/MetaMask/));

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Username' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByLabelText('Password', { selector: 'input' })).toBeNull());
    expect(continueAskedForPassword()).toBe(false);
    expect(screen.queryByRole('button', { name: /MetaMask/ })).toBeNull();

    await user.type(screen.getByRole('textbox', { name: 'Username' }), 'alice');
    await user.click(continueButton());

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
    expect(fapi.signUp.updates[0].get('username')).toBe('alice');
    expect(fapi.signUp.updates[0].get('password')).toBeNull();
    expect(fapi.client.sessions).toHaveLength(1);
  });

  it('shows the Protect check when Clerk asks for one', async () => {
    installWallet();
    const { fapi, user, navigate } = await renderWeb3SignUp({ signUp: { protectChecks: 1 } });

    await user.click(await walletButton(/MetaMask/));

    expect(await screen.findByRole('heading', { name: 'Verifying your request' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'I am human' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
    expect(fapi.signUp.proofTokens).toEqual(['proof_ptk_1']);
    expect(fapi.client.sessions).toHaveLength(1);
  });

  it('sends the legal consent the user gave on the start screen', async () => {
    installWallet();
    const { fapi, user } = await renderWeb3SignUp({
      environment: web3Environment(['web3_metamask_signature'], {
        attributes: {
          email_address: { required: true },
          password: { required: true },
          web3_wallet: { required: false },
        },
        user_settings: {
          sign_up: {
            allowlist_only: false,
            progressive: true,
            captcha_enabled: false,
            mode: 'public',
            legal_consent_enabled: true,
          },
        },
      }),
    });

    await user.click(await screen.findByRole('checkbox'));
    await user.click(await walletButton(/MetaMask/));

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(fapi.signUp.creations[0].get('legal_accepted')).toBe('true');
    expect(screen.getByRole('textbox', { name: 'Email address' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('keeps the wallet button busy and the rest of the screen disabled until the wallet answers', async () => {
    const signature = deferred<string>();
    installWallet({ sign: () => signature.promise });
    const { user, navigate } = await renderWeb3SignUp({
      environment: web3Environment(['web3_metamask_signature'], {
        attributes: {
          email_address: { required: true },
          password: { required: true },
          web3_wallet: { required: false },
        },
        user_settings: { social: { oauth_google: GOOGLE } },
      }),
    });

    await user.click(await walletButton(/MetaMask/));

    await waitFor(() => expect(screen.getByRole('button', { name: /MetaMask/ })).toHaveAttribute('aria-busy', 'true'));
    expect(screen.getByRole('button', { name: /Google/ })).toBeDisabled();
    expect(continueButton()).toHaveAttribute('aria-disabled', 'true');
    expect(continueButton()).not.toHaveAttribute('aria-busy');
    expect(navigate).not.toHaveBeenCalled();

    signature.resolve('not the signature');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Incorrect signature'));
    expect(await walletButton(/MetaMask/)).toBeEnabled();
  });

  it('keeps the start screen up while the wallet asks for the signature, when the wallet is all the instance needs', async () => {
    const signature = deferred<string>();
    const wallet = installWallet({ sign: () => signature.promise });
    const { user } = await renderWeb3SignUp();
    const sawStartOver = watchForStartOver();

    await user.click(await walletButton(/MetaMask/));
    await waitFor(() => expect(wallet).toHaveBeenCalledWith(expect.objectContaining({ method: 'personal_sign' })));

    await waitFor(() => expect(screen.getByRole('button', { name: /MetaMask/ })).toHaveAttribute('aria-busy', 'true'));
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();

    signature.resolve('not the signature');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Incorrect signature'));
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(await walletButton(/MetaMask/)).toBeEnabled();
    expect(sawStartOver()).toBe(false);
  });

  it('keeps the wallet button busy while the session activates and the organization task loads', async () => {
    installWallet();
    const { user } = await renderWeb3SignUp({ signUp: { sessionTasks: [{ key: 'choose-organization' }] } });
    const activation = holdRequests('post', '/v1/client/sessions/:id/touch');
    const memberships = holdRequests('get', '/v1/me/organization_memberships');

    await user.click(await walletButton(/MetaMask/));
    await waitFor(() => expect(activation.requests).toHaveLength(1));

    expect(screen.getByRole('button', { name: /MetaMask/ })).toHaveAttribute('aria-busy', 'true');

    activation.release();
    await waitFor(() => expect(memberships.requests).toHaveLength(1));

    expect(screen.getByRole('button', { name: /MetaMask/ })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();

    memberships.release();
    expect(await screen.findByRole('heading', { name: 'Create organization' })).toBeInTheDocument();
  });

  it('opens on the start screen, and signs up, when the client still holds a sign-up the wallet never signed', async () => {
    installWallet();
    const { user, navigate } = await renderWeb3SignUp({
      client: { ...fapiClient(), sign_up: fapiSignUp({ web3_wallet: WALLET.toLowerCase() }) },
    });

    expect(await walletButton(/MetaMask/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();

    await user.click(await walletButton(/MetaMask/));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
  });
});

describe('after a return from Google that went wrong', () => {
  it('drops what went wrong at Google once a wallet sign-up moves on to the missing fields', async () => {
    installWallet();
    const fapi = serveFapi({
      environment: web3Environment(['web3_metamask_signature'], {
        attributes: { username: { enabled: true, required: true } },
        user_settings: { social: { oauth_google: GOOGLE } },
      }),
      signUp: { oauth: { oauth_google: { error: { code: 'oauth_access_denied', message: 'Access was denied.' } } } },
    });
    const props = { routing: 'path', path: '/sign-up' } as const;
    window.history.replaceState(null, '', '/sign-up');
    const first = await renderWithClerk(<SignUp {...props} />);
    const leave = vi.spyOn(first.clerk, '__internal_windowNavigate').mockImplementation(() => {});
    await userEvent.setup().click(await walletButton(/Google/));
    await waitFor(() => expect(leave).toHaveBeenCalled());
    const callback = new URL(fapi.signUp.creations.at(-1)?.get('redirect_url') ?? '');
    first.unmount();
    resetAuthSignals();
    fapi.signUp.returnFromOAuth();
    window.history.replaceState(null, '', `${callback.pathname}${callback.search}${callback.hash}`);
    const view = await renderWithClerk(<SignUp {...props} />);
    stubEvmModules(view.clerk);
    expect(await screen.findByText('You did not grant access to your account.')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: /MetaMask/ }));

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(screen.queryByText('You did not grant access to your account.')).toBeNull();
  });
});

describe('signing in with a wallet that already has an account', () => {
  it.each([
    { landing: 'the sign-up fallback URL', search: '', to: expect.stringContaining('/welcome'), elsewhere: '/home' },
    {
      landing: 'the redirect_url from the query',
      search: '?redirect_url=%2Fdashboard',
      to: '/dashboard',
      elsewhere: '/welcome',
    },
  ])('signs that user in without creating a sign-up and lands on $landing', async ({ search, to, elsewhere }) => {
    window.history.replaceState(null, '', `${window.location.pathname}${search}`);
    installWallet();
    const requests = recordAuthRequests();
    const { fapi, user, navigate, clerk } = await renderWeb3SignUp(
      { signUp: { existingWallets: [WALLET] } },
      { signInFallbackRedirectUrl: '/home' },
    );

    await user.click(await walletButton(/MetaMask/));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(to));
    expect(navigate).not.toHaveBeenCalledWith(expect.stringContaining(elsewhere));
    expect(requests).toEqual([
      'POST /v1/client/sign_ins',
      'POST /v1/client/sign_ins/:id/prepare_first_factor',
      'POST /v1/client/sign_ins/:id/attempt_first_factor',
    ]);
    expect(fapi.signUp.creations).toHaveLength(0);
    expect(clerk.session?.user.id).toBe('user_wallet');
  });

  it('keeps the wallet button busy while that user is signed in', async () => {
    installWallet();
    const { user, navigate } = await renderWeb3SignUp({ signUp: { existingWallets: [WALLET] } });
    const activation = holdRequests('post', '/v1/client/sessions/:id/touch');

    await user.click(await walletButton(/MetaMask/));
    await waitFor(() => expect(activation.requests).toHaveLength(1));

    expect(screen.getByRole('button', { name: /MetaMask/ })).toHaveAttribute('aria-busy', 'true');

    activation.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
  });

  it('leaves Continue disabled but not busy while the wallet holds the screen for the sign-in', async () => {
    installWallet();
    const { user, navigate } = await renderWeb3SignUp({
      environment: web3Environment(['web3_metamask_signature'], {
        attributes: {
          email_address: { required: true },
          password: { required: true },
          web3_wallet: { required: false },
        },
      }),
      signUp: { existingWallets: [WALLET] },
    });
    const activation = holdRequests('post', '/v1/client/sessions/:id/touch');

    await user.click(await walletButton(/MetaMask/));
    await waitFor(() => expect(activation.requests).toHaveLength(1));

    expect(screen.getByRole('button', { name: /MetaMask/ })).toHaveAttribute('aria-busy', 'true');
    expect(continueButton()).toHaveAttribute('aria-disabled', 'true');
    expect(continueButton()).not.toHaveAttribute('aria-busy');

    activation.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
  });

  it.todo('goes to the second factor when the account the wallet signs in to needs one');

  it.todo('shows the Protect check when signing in with the wallet raises one');

  it('takes the user to the sign-in task route when the account the wallet signs in to has a task', async () => {
    installWallet();
    const { user, navigate } = await renderWeb3SignUp(
      { signUp: { existingWallets: [WALLET], sessionTasks: [{ key: 'choose-organization' }] } },
      { signInUrl: '/sign-in' },
    );

    await user.click(await walletButton(/MetaMask/));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('tasks/choose-organization')));
    const target = new URL(String(navigate.mock.calls.at(-1)?.[0]), window.location.origin);
    expect(target.pathname).toBe('/sign-in');
    expect(navigate).not.toHaveBeenCalledWith(expect.stringContaining('/welcome'));
  });
});

describe('when the wallet cannot sign up', () => {
  it('says no wallet is installed and sends nothing to Clerk', async () => {
    const requests = recordAuthRequests();
    const { user } = await renderWeb3SignUp();

    await user.click(await walletButton(/MetaMask/));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(MISSING_WALLET));
    expect(requests).toEqual([]);
    expect(await walletButton(/MetaMask/)).toBeEnabled();
  });

  it('says the user rejected the signature and lets them try again', async () => {
    let rejectNext = true;
    installWallet({
      sign: (message, account) => {
        if (rejectNext) {
          rejectNext = false;
          return Promise.reject(Object.assign(new Error('User denied message signature.'), { code: 4001 }));
        }
        return Promise.resolve(web3Signature(account, message));
      },
    });
    const { user, navigate } = await renderWeb3SignUp();
    const sawStartOver = watchForStartOver();

    await user.click(await walletButton(/MetaMask/));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(REJECTED));
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.queryByText('User denied message signature.')).toBeNull();
    expect(sawStartOver()).toBe(false);

    await user.click(await walletButton(/MetaMask/));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
  });

  it('keeps only Continue busy when the form finishes the sign-up after the wallet was rejected', async () => {
    installWallet({
      sign: () => Promise.reject(Object.assign(new Error('User denied message signature.'), { code: 4001 })),
    });
    const { user, navigate } = await renderWeb3SignUp({
      environment: web3Environment(['web3_metamask_signature'], {
        attributes: {
          username: { enabled: true, required: true },
          password: { enabled: true, required: true },
          web3_wallet: { required: false },
        },
      }),
    });
    await user.click(await walletButton(/MetaMask/));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(REJECTED));
    const activation = holdRequests('post', '/v1/client/sessions/:id/touch');

    await user.type(screen.getByRole('textbox', { name: 'Username' }), 'alice');
    await user.type(passwordField(), PASSWORD);
    await user.click(continueButton());
    await waitFor(() => expect(activation.requests).toHaveLength(1));

    expect(continueButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: /MetaMask/ })).not.toHaveAttribute('aria-busy');

    activation.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
  });

  it('shows the blocked notice when Clerk blocks the sign-up', async () => {
    installWallet();
    const { user } = await renderWeb3SignUp({
      signUp: { blocked: { trace_id: 'trace_123', title: 'Request blocked', description: 'Contact support.' } },
    });

    await user.click(await walletButton(/MetaMask/));

    expect(await screen.findByRole('heading', { name: 'Request blocked' })).toBeInTheDocument();
    expect(screen.getByText('Contact support.')).toBeInTheDocument();
  });

  it('shows why Clerk rejected the sign-up', async () => {
    installWallet();
    const { user } = await renderWeb3SignUp();
    const creation = holdRequests('post', '/v1/client/sign_ups');

    await user.click(await walletButton(/MetaMask/));
    await waitFor(() => expect(creation.requests).toHaveLength(1));
    creation.fail({
      status: 400,
      code: 'form_identifier_exists',
      longMessage: 'That web3 wallet is taken. Please try another.',
      meta: { param_name: 'web3_wallet' },
    });

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('That web3 wallet is taken.'));
    expect(await walletButton(/MetaMask/)).toBeEnabled();
  });

  it('shows the generic error when the wallet fails in a way Clerk does not describe', async () => {
    vi.stubGlobal('ethereum', { request: () => Promise.reject(new Error('The wallet crashed')) });
    const { user } = await renderWeb3SignUp();

    await user.click(await walletButton(/MetaMask/));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(GENERIC));
    expect(screen.queryByText('The wallet crashed')).toBeNull();
  });
});

function installSolanaWallets(...wallets: Array<ReturnType<typeof solanaWallet>>) {
  const unregister = registerWallets(...wallets);
  onTestFinished(unregister);
}

const solanaEnvironment = () => web3Environment(['web3_metamask_signature', 'web3_solana_signature']);

const chooser = () => screen.findByRole('heading', { name: 'Sign up with Solana' });

describe('opening the wallet chooser route without a Solana wallet to choose', () => {
  it('shows the start screen when the instance has no Solana sign-in', async () => {
    serveFapi({ environment: web3Environment(['web3_metamask_signature']) });
    await renderWithClerk(
      <>
        <SignUp />
        <RouteProbe />
      </>,
    );
    const user = userEvent.setup();
    await walletButton(/MetaMask/);

    await user.click(screen.getByRole('button', { name: 'Open the wallet chooser route' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(await walletButton(/MetaMask/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sign up with Solana' })).toBeNull();
  });

  it('shows the start screen during an invitation sign-up', async () => {
    window.history.replaceState(null, '', `${window.location.pathname}?__clerk_ticket=tkt_wallet`);
    serveFapi({
      environment: web3Environment(['web3_solana_signature'], {
        attributes: {
          email_address: { required: true },
          password: { required: true },
          web3_wallet: { required: false },
        },
      }),
      signUp: { tickets: { tkt_wallet: { emailAddress: EMAIL } } },
    });
    await renderWithClerk(
      <>
        <SignUp />
        <RouteProbe />
      </>,
    );
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Fill in missing fields' });

    await user.click(screen.getByRole('button', { name: 'Open the wallet chooser route' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(emailField()).toHaveValue(EMAIL);
    expect(screen.queryByRole('heading', { name: 'Sign up with Solana' })).toBeNull();
  });
});

describe('signing up with a Solana wallet', () => {
  it('lists only the installed wallets that can sign in with Solana, and wallets installed while it is open', async () => {
    installSolanaWallets(
      solanaWallet('Phantom'),
      solanaWallet('Viewer', { features: ['standard:connect'] }),
      solanaWallet('Ethereum only', { chains: ['eip155:1'] }),
    );
    const { user } = await renderWeb3SignUp({ environment: solanaEnvironment() });

    await user.click(await walletButton(/Solana/));

    expect(await chooser()).toBeInTheDocument();
    expect(await walletButton(/Phantom/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Viewer/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Ethereum only/ })).toBeNull();

    installSolanaWallets(solanaWallet('Backpack'));

    expect(await walletButton('Backpack')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Phantom' })).toBeInTheDocument();
  });

  it('says when no Solana wallet is installed, with a link to get one', async () => {
    const { user } = await renderWeb3SignUp({ environment: solanaEnvironment() });

    await user.click(await walletButton(/Solana/));

    expect(await screen.findByText(NO_SOLANA_WALLET, { exact: false })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'wallet extension' })).toHaveAttribute(
      'href',
      'https://solana.com/solana-wallets',
    );
  });

  it('signs up with the wallet the user picks, signing the message Clerk issued', async () => {
    installSolanaWallets(solanaWallet('Phantom'), solanaWallet('Backpack'));
    const requests = recordAuthRequests();
    const { fapi, user, navigate } = await renderWeb3SignUp({ environment: solanaEnvironment() });

    await user.click(await walletButton(/Solana/));
    await user.click(await walletButton('Phantom'));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
    expect(requests).toEqual([
      'POST /v1/client/sign_ins',
      'POST /v1/client/sign_ups',
      'POST /v1/client/sign_ups/:id/prepare_verification',
      'POST /v1/client/sign_ups/:id/attempt_verification',
    ]);
    expect(fapi.signUp.creations[0].get('web3_wallet')).toBe(SOLANA_WALLET);
    expect(fapi.signUp.preparations).toEqual(['web3_solana_signature']);
    expect(fapi.client.sessions[0].user.web3_wallets.map(({ web3_wallet }) => web3_wallet)).toEqual([SOLANA_WALLET]);
  });

  it('sends the legal consent from the start screen and asks for the fields the instance still needs', async () => {
    installSolanaWallets(solanaWallet('Phantom'));
    const { fapi, user } = await renderWeb3SignUp({
      environment: web3Environment(['web3_solana_signature'], {
        attributes: {
          email_address: { required: true },
          password: { required: true },
          web3_wallet: { required: false },
        },
        user_settings: {
          sign_up: {
            allowlist_only: false,
            progressive: true,
            captcha_enabled: false,
            mode: 'public',
            legal_consent_enabled: true,
          },
        },
      }),
    });

    await user.click(await screen.findByRole('checkbox'));
    await user.click(await walletButton(/Solana/));
    await user.click(await walletButton(/Phantom/));

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(fapi.signUp.creations[0].get('legal_accepted')).toBe('true');
    expect(screen.getByRole('textbox', { name: 'Email address' })).toBeInTheDocument();
  });

  it('goes back to the start screen', async () => {
    installSolanaWallets(solanaWallet('Phantom'));
    const { user } = await renderWeb3SignUp({ environment: solanaEnvironment() });

    await user.click(await walletButton(/Solana/));
    await chooser();
    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(await walletButton(/MetaMask/)).toBeInTheDocument();
  });

  it('clears the password typed on the start screen when the user gets back to it without pressing Back', async () => {
    installSolanaWallets(solanaWallet('Phantom'));
    serveFapi({
      environment: web3Environment(['web3_metamask_signature', 'web3_solana_signature'], {
        attributes: {
          email_address: { required: true },
          password: { required: true },
          web3_wallet: { required: false },
        },
      }),
    });
    await renderWithClerk(
      <>
        <SignUp />
        <RouteProbe />
      </>,
    );
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: 'Email address' }), EMAIL);
    await user.type(passwordField(), PASSWORD);

    await user.click(await walletButton(/Solana/));
    await chooser();
    await user.click(screen.getByRole('button', { name: 'Open the start route' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(emailField()).toHaveValue(EMAIL);
    expect(passwordField()).toHaveValue('');
  });

  it('clears a password typed again when the route moves to the chooser and back', async () => {
    installSolanaWallets(solanaWallet('Phantom'));
    serveFapi({
      environment: web3Environment(['web3_metamask_signature', 'web3_solana_signature'], {
        attributes: {
          email_address: { required: true },
          password: { required: true },
          web3_wallet: { required: false },
        },
      }),
    });
    await renderWithClerk(
      <>
        <SignUp />
        <RouteProbe />
      </>,
    );
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: 'Email address' }), EMAIL);
    await user.click(await walletButton(/Solana/));
    await chooser();
    await user.click(screen.getByRole('button', { name: 'Open the start route' }));
    await user.type(await screen.findByLabelText('Password', { selector: 'input' }), PASSWORD);

    await user.click(screen.getByRole('button', { name: 'Open the wallet chooser route' }));
    await chooser();
    await user.click(screen.getByRole('button', { name: 'Open the start route' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(emailField()).toHaveValue(EMAIL);
    expect(passwordField()).toHaveValue('');
  });

  it('shows the blocked notice in place of the chooser when Clerk blocks the sign-up', async () => {
    installSolanaWallets(solanaWallet('Phantom'));
    const { user } = await renderWeb3SignUp({
      environment: solanaEnvironment(),
      signUp: { blocked: { trace_id: 'trace_123', title: 'Request blocked', description: 'Contact support.' } },
    });

    await user.click(await walletButton(/Solana/));
    await user.click(await walletButton(/Phantom/));

    expect(await screen.findByRole('heading', { name: 'Request blocked' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sign up with Solana' })).toBeNull();
  });

  it('opens the chooser again with its wallets, without its spinner, after going back', async () => {
    installSolanaWallets(solanaWallet('Phantom'));
    const { user } = await renderWeb3SignUp({ environment: solanaEnvironment() });
    await user.click(await walletButton(/Solana/));
    await chooser();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { name: 'Create your account' });
    const chooserSpinner = watchFor(() => screen.queryByRole('progressbar', { name: 'Loading…' }) !== null);

    await user.click(await walletButton(/Solana/));

    expect(await chooser()).toBeInTheDocument();
    expect(await walletButton(/Phantom/)).toBeInTheDocument();
    expect(chooserSpinner()).toBe(false);
  });

  it('says the user rejected the signature and keeps the chooser open', async () => {
    installSolanaWallets(
      solanaWallet('Phantom', { sign: () => Promise.reject(new Error('User rejected the request.')) }),
    );
    const { user } = await renderWeb3SignUp({ environment: solanaEnvironment() });

    await user.click(await walletButton(/Solana/));
    await user.click(await walletButton(/Phantom/));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(REJECTED));
    expect(screen.getByRole('heading', { name: 'Sign up with Solana' })).toBeInTheDocument();
    expect(await walletButton(/Phantom/)).toBeEnabled();
  });

  it('keeps the chooser up, with the wallet busy, while the wallet asks for the signature', async () => {
    const signature = deferred<never>();
    const sign = vi.fn(() => signature.promise);
    installSolanaWallets(solanaWallet('Phantom', { sign }));
    const { user } = await renderWeb3SignUp({ environment: solanaEnvironment() });
    await user.click(await walletButton(/Solana/));
    const sawStartOver = watchForStartOver();

    await user.click(await walletButton(/Phantom/));
    await waitFor(() => expect(sign).toHaveBeenCalled());

    await waitFor(() => expect(screen.getByRole('button', { name: /Phantom/ })).toHaveAttribute('aria-busy', 'true'));
    expect(screen.getByRole('heading', { name: 'Sign up with Solana' })).toBeInTheDocument();

    signature.reject(new Error('User rejected the request.'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(REJECTED));
    expect(screen.getByRole('heading', { name: 'Sign up with Solana' })).toBeInTheDocument();
    expect(sawStartOver()).toBe(false);
  });

  it('keeps the chooser open and shows why when the new session cannot be activated', async () => {
    installSolanaWallets(solanaWallet('Phantom'));
    const { user, navigate } = await renderWeb3SignUp({ environment: solanaEnvironment() });
    await user.click(await walletButton(/Solana/));
    const activation = holdRequests('post', '/v1/client/sessions/:id/touch');

    await user.click(await walletButton(/Phantom/));
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    activation.fail({ status: 400, code: 'form_param_invalid', longMessage: ACTIVATION_ERROR });

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ACTIVATION_ERROR));
    expect(screen.getByRole('heading', { name: 'Sign up with Solana' })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows the organization task in the same card when the new session has one', async () => {
    installSolanaWallets(solanaWallet('Phantom'));
    const { user, navigate } = await renderWeb3SignUp({
      environment: solanaEnvironment(),
      signUp: { sessionTasks: [{ key: 'choose-organization' }] },
    });
    await user.click(await walletButton(/Solana/));

    await user.click(await walletButton(/Phantom/));

    expect(await screen.findByRole('heading', { name: 'Create organization' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sign up with Solana' })).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the picked wallet busy while the session activates and the organization task loads', async () => {
    installSolanaWallets(solanaWallet('Phantom'));
    const { user } = await renderWeb3SignUp({
      environment: solanaEnvironment(),
      signUp: { sessionTasks: [{ key: 'choose-organization' }] },
    });
    await user.click(await walletButton(/Solana/));
    const activation = holdRequests('post', '/v1/client/sessions/:id/touch');
    const memberships = holdRequests('get', '/v1/me/organization_memberships');

    await user.click(await walletButton(/Phantom/));
    await waitFor(() => expect(activation.requests).toHaveLength(1));

    expect(screen.getByRole('button', { name: /Phantom/ })).toHaveAttribute('aria-busy', 'true');

    activation.release();
    await waitFor(() => expect(memberships.requests).toHaveLength(1));

    expect(screen.getByRole('button', { name: /Phantom/ })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    expect(screen.getByRole('heading', { name: 'Sign up with Solana' })).toBeInTheDocument();

    memberships.release();
    expect(await screen.findByRole('heading', { name: 'Create organization' })).toBeInTheDocument();
  });

  it.todo('loads the Solana wallets again when Solana is pressed after they failed to load');

  it.todo('returns to the start screen when the browser goes back from the chooser, in a URL routing mode');
});
