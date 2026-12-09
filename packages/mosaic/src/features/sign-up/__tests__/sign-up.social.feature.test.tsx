import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, StrictMode } from 'react';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { tick } from '../../../__tests__/async';
import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { type FakeFapiSeed, holdRequests, serveFapi } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  type FapiEnvironmentOverrides,
  fapiSession,
  fapiSignUp,
  fapiUser,
  fapiVerification,
} from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { registerWallets, solanaWallet } from '../../../__tests__/feature/wallets';
import { MosaicProvider } from '../../../mosaic-provider';
import { SignUp } from '../sign-up';
import {
  codeSent,
  continueButton,
  EMAIL,
  enterCode,
  environment,
  legacyNextStepRoute,
  renderSignUp,
  renderSignUpWithRouteProbe,
  RouteProbe,
  signedInSession,
  submitStart,
  visitWithQuery,
  watchForHeading,
  web3Environment,
} from './sign-up.fixtures';

const GOOGLE = {
  enabled: true,
  required: false,
  authenticatable: true,
  strategy: 'oauth_google' as const,
  name: 'Google',
  logo_url: null,
};

const TEST_PAGE = window.location.pathname;

const PATH_ROUTING = { routing: 'path', path: '/sign-up' } as const;

const DASHBOARD = encodeURIComponent(`${window.location.origin}/dashboard`);

afterEach(() => {
  window.history.replaceState(null, '', TEST_PAGE);
});

function socialEnvironment(overrides: FapiEnvironmentOverrides = {}) {
  return environment({
    ...overrides,
    user_settings: { social: { oauth_google: GOOGLE }, ...overrides.user_settings },
  });
}

async function startWithGoogle(
  seed: FakeFapiSeed,
  options?: Parameters<typeof renderWithClerk>[1],
  provider: RegExp = /Google/,
  ui: ReactElement = <SignUp {...PATH_ROUTING} />,
) {
  const fapi = serveFapi({ environment: socialEnvironment(), ...seed });
  const first = await renderWithClerk(ui, options);
  const leave = vi.spyOn(first.clerk, '__internal_windowNavigate').mockImplementation(() => {});
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: provider }));
  await waitFor(() => expect(leave).toHaveBeenCalled());
  return { fapi, first, leave, user };
}

async function returnFromGoogle(
  fapi: ReturnType<typeof serveFapi>,
  first: Awaited<ReturnType<typeof renderWithClerk>>,
  options?: Parameters<typeof renderWithClerk>[1],
  ui: ReactElement = <SignUp {...PATH_ROUTING} />,
) {
  window.history.replaceState(null, '', leaveForCallback(fapi, first));
  return renderWithClerk(ui, options);
}

function leaveForCallback(
  fapi: ReturnType<typeof serveFapi>,
  first: Awaited<ReturnType<typeof renderWithClerk>>,
): string {
  const started = [...fapi.signUp.creations, ...fapi.signUp.updates].filter(body => body.has('redirect_url'));
  const callback = new URL(started.at(-1)?.get('redirect_url') ?? '');
  first.unmount();
  resetAuthSignals();
  fapi.signUp.returnFromOAuth();
  return `${callback.pathname}${callback.search}${callback.hash}`;
}

const SIGN_IN_LANDINGS = [
  { landing: 'the sign-in fallback URL', search: '', to: expect.stringContaining('/home'), elsewhere: '/dashboard' },
  {
    landing: 'the redirect_url from the query',
    search: '?redirect_url=%2Fdashboard',
    to: '/dashboard',
    elsewhere: '/home',
  },
];

const legalConsentEnvironment = (google: { required: boolean }) =>
  environment({
    user_settings: {
      social: { oauth_google: { ...GOOGLE, ...google } },
      sign_up: {
        allowlist_only: false,
        progressive: true,
        captcha_enabled: false,
        mode: 'public',
        legal_consent_enabled: true,
      },
    },
  });

const signUpWithPassword = { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }) };

describe('starting with a social provider', () => {
  it.each([
    { landing: 'the after sign-up URL', search: '', pathname: '/welcome' },
    { landing: 'the redirect_url from the query', search: '?redirect_url=%2Fdashboard', pathname: '/dashboard' },
  ])(
    'starts Google sign-up with a callback URL that brings the user back to sign-up, then on to $landing',
    async ({ search, pathname }) => {
      window.history.replaceState(null, '', `${window.location.pathname}${search}`);

      const { fapi, leave } = await startWithGoogle({}, { signUpFallbackRedirectUrl: '/welcome' });

      expect(String(leave.mock.calls[0][0])).toBe('https://oauth.example/authorize?strategy=oauth_google');
      expect(fapi.signUp.creations).toHaveLength(1);
      expect(fapi.signUp.creations[0].get('strategy')).toBe('oauth_google');
      expect(fapi.signUp.creations[0].get('redirect_url')).toBeTruthy();
      expect(new URL(fapi.signUp.creations[0].get('action_complete_redirect_url') ?? '').pathname).toBe(pathname);
    },
  );

  it('starts Google with a callback to this page that carries the redirect params, in virtual routing', async () => {
    window.history.replaceState(null, '', `${TEST_PAGE}?redirect_url=%2Fdashboard`);

    const { fapi } = await startWithGoogle({}, { signUpFallbackRedirectUrl: '/welcome' }, /Google/, <SignUp />);

    expect(fapi.signUp.creations[0].get('redirect_url')).toBe(
      `${window.location.origin}${TEST_PAGE}?redirect_url=${DASHBOARD}&l.sign-up=sso-callback&sign_up_fallback_redirect_url=${encodeURIComponent(`${window.location.origin}/welcome`)}`,
    );
  });

  it('sends the accepted legal terms and the unsafe metadata with the Google sign-up', async () => {
    const fapi = serveFapi({
      environment: socialEnvironment({
        user_settings: {
          social: { oauth_google: GOOGLE },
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
    const { clerk } = await renderWithClerk(<SignUp unsafeMetadata={{ plan: 'pro' }} />);
    vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});
    const user = userEvent.setup();

    await user.click(await screen.findByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /Google/ }));

    await waitFor(() => expect(fapi.signUp.creations).toHaveLength(1));
    expect(fapi.signUp.creations[0].get('legal_accepted')).toBe('true');
    expect(JSON.parse(fapi.signUp.creations[0].get('unsafe_metadata') ?? '{}')).toEqual({ plan: 'pro' });
  });

  it('starts a new sign-up from start even when an earlier one is still on the client', async () => {
    const fapi = serveFapi({ environment: socialEnvironment() });
    const { clerk } = await renderWithClerk(
      <>
        <SignUp />
        <RouteProbe />
      </>,
    );
    const leave = vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});
    const user = userEvent.setup();
    await submitStart(user);
    await screen.findByRole('heading', { name: 'Verify your email' });
    await codeSent();

    await user.click(screen.getByRole('button', { name: 'Open the start route' }));
    await user.click(await screen.findByRole('button', { name: /Google/ }));

    await waitFor(() => expect(leave).toHaveBeenCalled());
    expect(fapi.signUp.creations).toHaveLength(2);
    expect(fapi.signUp.creations[1].get('strategy')).toBe('oauth_google');
    expect(fapi.signUp.updates.filter(update => update.get('strategy'))).toEqual([]);
  });

  it('offers only the providers on start when the instance signs up with social accounts alone', async () => {
    await renderSignUp({
      environment: socialEnvironment({
        attributes: { email_address: { enabled: false }, password: { enabled: false } },
        user_settings: {
          social: { oauth_google: GOOGLE },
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

    expect(await screen.findByRole('button', { name: /Google/ })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('shows Google as busy and leaves Continue disabled but not busy while Google starts', async () => {
    serveFapi({ environment: socialEnvironment() });
    const { clerk } = await renderWithClerk(<SignUp />);
    const leave = vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});
    const hold = holdRequests('post', '/v1/client/sign_ups');
    const user = userEvent.setup();
    const submit = () => screen.getByRole('button', { name: /^Continue(?! with)/ });

    await user.click(await screen.findByRole('button', { name: /Google/ }));

    await waitFor(() => expect(hold.requests).toHaveLength(1));
    expect(screen.getByRole('button', { name: /Google/ })).toHaveAttribute('aria-busy', 'true');
    expect(submit()).toHaveAttribute('aria-disabled', 'true');
    expect(submit()).not.toHaveAttribute('aria-busy');

    hold.release();

    await waitFor(() => expect(leave).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: /Google/ })).toHaveAttribute('aria-busy', 'true');
    expect(submit()).toHaveAttribute('aria-disabled', 'true');
    expect(submit()).not.toHaveAttribute('aria-busy');
  });

  it('shows why Google failed to start in place of the error from an earlier Continue', async () => {
    serveFapi({ environment: socialEnvironment() });
    await renderWithClerk(<SignUp />);
    const user = userEvent.setup();
    const submitted = holdRequests('post', '/v1/client/sign_ups');
    await submitStart(user);
    await waitFor(() => expect(submitted.requests).toHaveLength(1));
    submitted.fail('signup_rate_limit_exceeded', 'Sign-up rate limit exceeded for this instance.');
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Too many requests. Please try again in a bit.'),
    );

    const google = holdRequests('post', '/v1/client/sign_ups');
    await user.click(screen.getByRole('button', { name: /Google/ }));
    await waitFor(() => expect(google.requests).toHaveLength(1));
    google.fail('form_param_invalid', 'Google could not be reached.');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Google could not be reached.'));
    expect(screen.getByRole('alert')).not.toHaveTextContent('Too many requests');
  });

  it('replaces the form with the blocked notice when starting with Google is blocked', async () => {
    serveFapi({
      environment: socialEnvironment(),
      signUp: { blocked: { trace_id: 'trace_123', title: 'Request blocked', description: 'Contact support.' } },
    });
    await renderWithClerk(<SignUp />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Google/ }));

    expect(await screen.findByRole('heading', { name: 'Request blocked' })).toBeInTheDocument();
    expect(screen.getByText('Contact support.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Google/ })).toBeNull();
  });
});

describe('coming back from the provider', () => {
  it('asks for what Google did not provide after the return, then completes', async () => {
    const seed: FakeFapiSeed = {
      environment: socialEnvironment({ attributes: { username: { enabled: true, required: true } } }),
      signUp: { oauth: { oauth_google: { emailAddress: EMAIL } } },
    };
    const { fapi, first } = await startWithGoogle(seed);

    const { navigate } = await returnFromGoogle(fapi, first);

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-up/continue');
    expect(screen.queryByRole('button', { name: /Google/ })).toBeNull();
    expect(screen.queryByLabelText('Password')).toBeNull();

    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: 'Username' }), 'alice');
    await user.click(continueButton());

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(fapi.signUp.updates.at(-1)?.get('username')).toBe('alice');
    expect(fapi.client.sessions).toHaveLength(1);
  });

  it('replaces the callback route with the screen the return leads to, in the same history entry', async () => {
    const { fapi, first } = await startWithGoogle({
      environment: socialEnvironment({ attributes: { username: { enabled: true, required: true } } }),
      signUp: { oauth: { oauth_google: { emailAddress: EMAIL } } },
    });
    window.history.replaceState(null, '', leaveForCallback(fapi, first));
    const entries = window.history.length;

    await renderWithClerk(<SignUp {...PATH_ROUTING} />);

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-up/continue');
    expect(window.history.length).toBe(entries);
  });

  it('creates the account once Google returns when the instance signs up with Google alone', async () => {
    const { fapi } = await startWithGoogle({
      environment: socialEnvironment({
        attributes: {
          email_address: { enabled: false },
          password: { enabled: false },
          username: { enabled: false },
        },
      }),
      signUp: { oauth: { oauth_google: { emailAddress: EMAIL } } },
    });
    expect(fapi.client.sessions).toHaveLength(0);

    fapi.signUp.returnFromOAuth();

    expect(fapi.client.sessions).toHaveLength(1);
    expect(fapi.client.sessions[0].user?.email_addresses[0].email_address).toBe(EMAIL);
  });

  it.each([
    {
      routing: 'virtual',
      page: '/app',
      props: {},
      callback: `/app?redirect_url=${DASHBOARD}&l.sign-up=sso-callback`,
    },
    {
      routing: 'path',
      page: '/sign-up',
      props: PATH_ROUTING,
      callback: `/sign-up/sso-callback?redirect_url=${DASHBOARD}`,
    },
  ] as const)(
    'comes back to the page it left and completes, in $routing routing',
    async ({ page, props, callback }) => {
      visitWithQuery(`${page}?redirect_url=%2Fdashboard`);
      const { fapi, first } = await startWithGoogle(
        {
          environment: socialEnvironment({ attributes: { username: { enabled: true, required: true } } }),
          signUp: { oauth: { oauth_google: { emailAddress: EMAIL } } },
        },
        undefined,
        /Google/,
        <SignUp {...props} />,
      );

      expect(fapi.signUp.creations[0].get('redirect_url')).toBe(`${window.location.origin}${callback}`);

      const { navigate } = await returnFromGoogle(fapi, first, undefined, <SignUp {...props} />);

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(window.location.pathname).toBe(props.routing === 'path' ? '/sign-up/continue' : page);
      expect(window.location.href).not.toContain('sso-callback');
      const user = userEvent.setup();
      await user.type(screen.getByRole('textbox', { name: 'Username' }), 'alice');
      await user.click(continueButton());

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.signUp.creations).toHaveLength(1);
      expect(fapi.signUp.updates.at(-1)?.get('username')).toBe('alice');
      expect(fapi.client.sessions).toHaveLength(1);
    },
  );

  it('completes a virtual return when sign-up mounts after Clerk has loaded', async () => {
    visitWithQuery(`${TEST_PAGE}?redirect_url=%2Fdashboard`);
    const { fapi, first } = await startWithGoogle(
      {
        environment: socialEnvironment({ attributes: { username: { enabled: true, required: true } } }),
        signUp: { oauth: { oauth_google: { emailAddress: EMAIL } } },
      },
      undefined,
      /Google/,
      <SignUp />,
    );

    const { rerender } = await returnFromGoogle(fapi, first, undefined, <div />);
    rerender(<SignUp />);

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
  });

  it('comes back and completes when links use the __clerk_link prefix', async () => {
    const withLinkPrefix = (
      <MosaicProvider routing={{ keyPrefix: { query: 'l', link: 'l' } }}>
        <SignUp />
      </MosaicProvider>
    );
    visitWithQuery(`${TEST_PAGE}?redirect_url=%2Fdashboard`);
    const { fapi, first } = await startWithGoogle(
      {
        environment: socialEnvironment({ attributes: { username: { enabled: true, required: true } } }),
        signUp: { oauth: { oauth_google: { emailAddress: EMAIL } } },
      },
      undefined,
      /Google/,
      withLinkPrefix,
    );

    expect(fapi.signUp.creations[0].get('redirect_url')).toContain('__clerk_link.sign-up=sso-callback');
    await returnFromGoogle(fapi, first, undefined, withLinkPrefix);

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
  });

  it('comes back from a Google sign-up started on the continue route and completes', async () => {
    visitWithQuery('/sign-up/continue');
    const fapi = serveFapi({
      environment: socialEnvironment({ attributes: { username: { enabled: true, required: true } } }),
      client: {
        ...fapiClient(),
        sign_up: fapiSignUp({
          email_address: EMAIL,
          has_password: true,
          verifications: {
            ...fapiSignUp().verifications!,
            email_address: {
              ...fapiSignUp().verifications!.email_address,
              ...fapiVerification('email_code', { status: 'verified' }),
              next_action: '',
            },
          },
        }),
      },
      signUp: { oauth: { oauth_google: { emailAddress: EMAIL } } },
    });
    const first = await renderWithClerk(<SignUp {...PATH_ROUTING} />);
    const leave = vi.spyOn(first.clerk, '__internal_windowNavigate').mockImplementation(() => {});
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Fill in missing fields' });
    await user.click(screen.getByRole('button', { name: /Google/ }));
    await waitFor(() => expect(leave).toHaveBeenCalled());

    const { navigate } = await returnFromGoogle(fapi, first, { signUpFallbackRedirectUrl: '/welcome' });

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Google/ })).toBeNull();
    await user.type(screen.getByRole('textbox', { name: 'Username' }), 'alice');
    await user.click(continueButton());

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
    expect(fapi.signUp.creations).toHaveLength(0);
    expect(fapi.signUp.updates.map(update => update.get('strategy') ?? update.get('username'))).toEqual([
      'oauth_google',
      'alice',
    ]);
    expect(fapi.client.sessions).toHaveLength(1);
  });

  it('asks for the missing fields before it verifies the email after the return, as legacy does', async () => {
    visitWithQuery('/sign-up/continue');
    const fapi = serveFapi({
      environment: socialEnvironment({ attributes: { username: { enabled: true, required: true } } }),
      client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }) },
      signUp: { oauth: { oauth_google: { emailAddress: EMAIL } } },
    });
    const first = await renderWithClerk(<SignUp {...PATH_ROUTING} />);
    const leave = vi.spyOn(first.clerk, '__internal_windowNavigate').mockImplementation(() => {});
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Fill in missing fields' });
    await user.click(screen.getByRole('button', { name: /Google/ }));
    await waitFor(() => expect(leave).toHaveBeenCalled());

    const { clerk } = await returnFromGoogle(fapi, first);

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-up/continue');
    expect(clerk.client?.signUp.unverifiedFields).toEqual(['email_address']);
    expect(await legacyNextStepRoute(clerk.client!.signUp)).toBe('continue');

    await user.type(screen.getByRole('textbox', { name: 'Username' }), 'alice');
    await user.click(continueButton());

    expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-up/continue/verify-email-address');
  });

  it('shows what went wrong at Google on the start form', async () => {
    const { fapi, first } = await startWithGoogle({
      signUp: {
        oauth: { oauth_google: { error: { code: 'oauth_access_denied', message: 'Access was denied.' } } },
      },
    });

    await returnFromGoogle(fapi, first);

    expect(await screen.findByText('You did not grant access to your account.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-up');
  });

  it('shows what went wrong at Google on the start form when another component handled the return, as legacy does', async () => {
    const { fapi, first } = await startWithGoogle({
      signUp: {
        oauth: { oauth_google: { error: { code: 'oauth_access_denied', message: 'Access was denied.' } } },
      },
    });
    first.unmount();
    resetAuthSignals();
    fapi.signUp.returnFromOAuth();
    window.history.replaceState(null, '', '/sign-up');

    await renderWithClerk(<SignUp {...PATH_ROUTING} />);

    expect(await screen.findByText('You did not grant access to your account.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
  });

  it('drops what went wrong at Google once the user opens the wallet chooser', async () => {
    onTestFinished(registerWallets(solanaWallet('Phantom')));
    const { fapi, first } = await startWithGoogle({
      environment: web3Environment(['web3_solana_signature'], { user_settings: { social: { oauth_google: GOOGLE } } }),
      signUp: {
        oauth: { oauth_google: { error: { code: 'oauth_access_denied', message: 'Access was denied.' } } },
      },
    });
    await returnFromGoogle(fapi, first);
    expect(await screen.findByText('You did not grant access to your account.')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: /Solana/ }));

    expect(await screen.findByRole('heading', { name: 'Sign up with Solana' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Phantom/ })).toBeInTheDocument();
    expect(screen.queryByText('You did not grant access to your account.')).toBeNull();
  });

  it('shows a generic error when Google returns one that is not meant for users', async () => {
    const { fapi, first } = await startWithGoogle({
      signUp: {
        oauth: { oauth_google: { error: { code: 'internal_clerk_error', message: 'Raw server detail.' } } },
      },
    });

    await returnFromGoogle(fapi, first);

    expect(await screen.findByText('Something went wrong. Please try again.')).toBeInTheDocument();
    expect(screen.queryByText('Raw server detail.')).toBeNull();
  });

  it('keeps the denial on screen when an invitee comes back from Google, and does not redeem the ticket again', async () => {
    window.history.replaceState(null, '', `${window.location.pathname}?__clerk_ticket=tkt_invite`);
    const { fapi, first } = await startWithGoogle({
      signUp: {
        tickets: { tkt_invite: { emailAddress: EMAIL } },
        oauth: { oauth_google: { error: { code: 'oauth_access_denied', message: 'Access was denied.' } } },
      },
    });
    expect(fapi.signUp.updates.at(-1)?.get('strategy')).toBe('oauth_google');

    await returnFromGoogle(fapi, first);

    expect(await screen.findByText('You did not grant access to your account.')).toBeInTheDocument();
    await waitFor(() => expect(window.location.search).not.toContain('__clerk_ticket'));
    expect(screen.getByText('You did not grant access to your account.')).toBeInTheDocument();
    expect(fapi.signUp.creations.filter(body => body.get('strategy') === 'ticket')).toHaveLength(1);
  });

  it('replaces the form with the blocked notice when the return from Google was blocked', async () => {
    const { fapi, first } = await startWithGoogle({
      signUp: {
        oauth: {
          oauth_google: {
            error: {
              code: 'action_blocked',
              message: 'Request blocked',
              meta: { trace_id: 'trace_123', title: 'Request blocked', description: 'Contact support.' },
            },
          },
        },
      },
    });

    await returnFromGoogle(fapi, first);

    expect(await screen.findByRole('heading', { name: 'Request blocked' })).toBeInTheDocument();
    expect(screen.getByText('Contact support.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Create your account' })).toBeNull();
    expect(window.location.pathname).toBe('/sign-up');
  });

  it('keeps the loading screen up until it leaves for the task route when Google finished the sign-up with a task sign-up does not show', async () => {
    const { fapi, first } = await startWithGoogle({
      client: fapiClient([signedInSession]),
      signUp: { oauth: { oauth_google: { emailAddress: EMAIL } }, sessionTasks: [{ key: 'setup-mfa' }] },
    });
    const hold = holdRequests('post', '/v1/client/sessions/:id/touch');
    const sawStart = watchForHeading('Create your account');

    const { clerk, navigate } = await returnFromGoogle(fapi, first, { signInUrl: '/sign-in' });

    await waitFor(() => expect(hold.requests).toHaveLength(1));
    expect(fapi.client.sign_up).toBeNull();
    expect(clerk.session?.currentTask?.key).toBe('setup-mfa');
    expect(screen.getByRole('progressbar', { name: 'Loading…' })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
    hold.release();

    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/sign-in#/tasks/setup-mfa'));
    expect(sawStart()).toBe(false);
  });

  it('leaves for the task route once and shows nothing when Google finished the sign-up with such a task, in single-session mode', async () => {
    const { fapi, first } = await startWithGoogle({
      environment: socialEnvironment({ auth_config: { single_session_mode: true } }),
      signUp: { oauth: { oauth_google: { emailAddress: EMAIL } }, sessionTasks: [{ key: 'setup-mfa' }] },
    });
    const hold = holdRequests('post', '/v1/client/sessions/:id/touch');
    const sawStart = watchForHeading('Create your account');

    const { container, navigate } = await returnFromGoogle(fapi, first, { signInUrl: '/sign-in' });

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/sign-in#/tasks/setup-mfa')));
    await tick();
    hold.release();

    expect(container).toBeEmptyDOMElement();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(sawStart()).toBe(false);
  });

  it('asks for what Google did not provide when another session on the client has a task', async () => {
    const pendingSession = fapiSession({ ...signedInSession, status: 'pending', tasks: [{ key: 'setup-mfa' }] });
    const { fapi, first } = await startWithGoogle({
      environment: socialEnvironment({ attributes: { username: { enabled: true, required: true } } }),
      client: fapiClient([pendingSession]),
      signUp: { oauth: { oauth_google: { emailAddress: EMAIL } } },
    });

    const { navigate } = await returnFromGoogle(fapi, first, { signInUrl: '/sign-in' });

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('coming back with an account that already has a user', () => {
  it.each(SIGN_IN_LANDINGS)(
    'signs in instead and lands on $landing when the Google account already belongs to a user',
    async ({ search, to, elsewhere }) => {
      window.history.replaceState(null, '', `${window.location.pathname}${search}`);
      const { fapi, first } = await startWithGoogle({
        signUp: { oauth: { oauth_google: { existingUser: { emailAddress: EMAIL } } } },
      });

      const { navigate } = await returnFromGoogle(fapi, first, { signInFallbackRedirectUrl: '/home' });

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(to));
      expect(navigate).not.toHaveBeenCalledWith(expect.stringContaining(elsewhere));
      expect(fapi.signUp.transfers).toHaveLength(1);
      expect(fapi.client.sessions).toHaveLength(1);
    },
  );

  it('stays on the callback route while the transfer runs, as the page clerk-js handles the return on does', async () => {
    const { fapi, first } = await startWithGoogle({
      signUp: { oauth: { oauth_google: { existingUser: { emailAddress: EMAIL } } } },
    });
    const transfer = holdRequests('post', '/v1/client/sign_ins');
    const { navigate } = await returnFromGoogle(fapi, first, { signInFallbackRedirectUrl: '/home' });
    await waitFor(() => expect(transfer.requests).toHaveLength(1));
    await tick();
    await tick();

    expect(window.location.pathname).toBe('/sign-up/sso-callback');

    transfer.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/home')));
  });

  it.each([
    { mounted: 'on its own', ui: <SignUp /> },
    {
      mounted: 'in StrictMode',
      ui: (
        <StrictMode>
          <SignUp />
        </StrictMode>
      ),
    },
  ])(
    'transfers the account once and signs in when a virtual sign-up mounts $mounted after Clerk has loaded',
    async ({ ui }) => {
      const { fapi, first } = await startWithGoogle(
        { signUp: { oauth: { oauth_google: { existingUser: { emailAddress: EMAIL } } } } },
        undefined,
        /Google/,
        <SignUp />,
      );
      const { navigate, rerender } = await returnFromGoogle(
        fapi,
        first,
        { signInFallbackRedirectUrl: '/home' },
        <div />,
      );
      const transfer = holdRequests('post', '/v1/client/sign_ins');

      rerender(ui);

      await waitFor(() => expect(transfer.requests).toHaveLength(1));
      transfer.release();
      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/home')));
      expect(transfer.requests).toHaveLength(1);
      expect(fapi.client.sessions).toHaveLength(1);
    },
  );

  it('signs in once when sign-up remounts while the transfer is still running', async () => {
    const { fapi, first } = await startWithGoogle({
      signUp: { oauth: { oauth_google: { existingUser: { emailAddress: EMAIL } } } },
    });
    const transfer = holdRequests('post', '/v1/client/sign_ins');
    const { navigate, rerender } = await returnFromGoogle(fapi, first, { signInFallbackRedirectUrl: '/home' });
    await waitFor(() => expect(transfer.requests).toHaveLength(1));

    rerender(
      <SignUp
        key='remounted'
        {...PATH_ROUTING}
      />,
    );
    await tick();
    await tick();
    transfer.release();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/home')));
    expect(transfer.requests).toHaveLength(1);
    expect(fapi.client.sessions).toHaveLength(1);
  });

  it('signs in once when sign-up remounts while the session the transfer created is being activated', async () => {
    const { fapi, first } = await startWithGoogle({
      signUp: { oauth: { oauth_google: { existingUser: { emailAddress: EMAIL } } } },
    });
    const activation = holdRequests('post', '/v1/client/sessions/:id/touch');
    const { navigate, rerender } = await returnFromGoogle(fapi, first, { signInFallbackRedirectUrl: '/home' });
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    const sawStart = watchForHeading('Create your account');

    rerender(
      <SignUp
        key='remounted'
        {...PATH_ROUTING}
      />,
    );
    await tick();
    await tick();
    activation.release();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/home')));
    expect(fapi.signUp.transfers).toHaveLength(1);
    expect(fapi.client.sessions).toHaveLength(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(sawStart()).toBe(false);
  });

  it('signs in instead when sign-up opens again off the sso-callback route before the transfer ran', async () => {
    const { fapi, first } = await startWithGoogle({
      signUp: { oauth: { oauth_google: { existingUser: { emailAddress: EMAIL } } } },
    });
    first.unmount();
    resetAuthSignals();
    fapi.signUp.returnFromOAuth();
    const transfer = holdRequests('post', '/v1/client/sign_ins');

    const { navigate } = await renderWithClerk(<SignUp />, { signInFallbackRedirectUrl: '/home' });

    expect(screen.getByRole('progressbar', { name: 'Loading…' })).toBeInTheDocument();
    await waitFor(() => expect(transfer.requests).toHaveLength(1));
    transfer.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/home')));
    expect(fapi.signUp.transfers).toHaveLength(1);
    expect(fapi.client.sessions).toHaveLength(1);
  });

  it('hands a transfer that still needs a second factor to the sign-in factor-two route, keeping redirect_url', async () => {
    window.history.replaceState(null, '', `${window.location.pathname}?redirect_url=%2Fdashboard`);
    const { fapi, first } = await startWithGoogle({
      signUp: { oauth: { oauth_google: { existingUser: { emailAddress: EMAIL, secondFactor: true } } } },
    });

    const { navigate } = await returnFromGoogle(fapi, first, { signInUrl: '/sign-in' });

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/sign-in')));
    const target = new URL(String(navigate.mock.calls.at(-1)?.[0]), window.location.origin);
    const route = new URL(target.hash.slice(1), target.origin);
    expect(target.pathname).toBe('/sign-in');
    expect(route.pathname).toBe('/factor-two');
    expect(new URL(route.searchParams.get('redirect_url') ?? '', target.origin).pathname).toBe('/dashboard');
    expect(fapi.client.sessions).toHaveLength(0);
  });

  it('shows the organization task in the same card when a user who signs in instead has one', async () => {
    const { fapi, first } = await startWithGoogle({
      signUp: {
        oauth: { oauth_google: { existingUser: { emailAddress: EMAIL } } },
        sessionTasks: [{ key: 'choose-organization' }],
      },
    });
    const sawStart = watchForHeading('Create your account');

    const { navigate } = await returnFromGoogle(fapi, first, {
      signInUrl: '/sign-in',
      signInFallbackRedirectUrl: '/home',
    });

    expect(await screen.findByRole('heading', { name: 'Create organization' })).toBeInTheDocument();
    expect(fapi.signUp.transfers).toHaveLength(1);
    expect(navigate).not.toHaveBeenCalled();
    expect(sawStart()).toBe(false);
  });

  it('takes a user who signs in instead to the sign-in task route for a task it does not show', async () => {
    const { fapi, first } = await startWithGoogle({
      signUp: {
        oauth: { oauth_google: { existingUser: { emailAddress: EMAIL } } },
        sessionTasks: [{ key: 'setup-mfa' }],
      },
    });

    const { navigate } = await returnFromGoogle(fapi, first, {
      signInUrl: '/sign-in',
      signInFallbackRedirectUrl: '/home',
    });

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('tasks/setup-mfa')));
    expect(navigate).not.toHaveBeenCalledWith(expect.stringContaining('/home'));
  });

  it.each(SIGN_IN_LANDINGS)(
    'switches to the session already signed in to the Google account and lands on $landing',
    async ({ search, to, elsewhere }) => {
      window.history.replaceState(null, '', `${window.location.pathname}${search}`);
      const otherSession = fapiSession({ id: 'sess_other', user: fapiUser({ id: 'user_other' }) });
      const { fapi, first } = await startWithGoogle({
        client: fapiClient([otherSession, signedInSession]),
        signUp: { oauth: { oauth_google: { signedInSession: signedInSession.id } } },
      });

      const { clerk, navigate } = await returnFromGoogle(fapi, first, { signInFallbackRedirectUrl: '/home' });

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(to));
      expect(navigate).not.toHaveBeenCalledWith(expect.stringContaining(elsewhere));
      expect(clerk.session?.id).toBe(signedInSession.id);
      expect(fapi.signUp.transfers).toHaveLength(0);
    },
  );

  it('switches once when sign-up remounts while the session already signed in to the Google account is being activated', async () => {
    const otherSession = fapiSession({ id: 'sess_other', user: fapiUser({ id: 'user_other' }) });
    const { fapi, first } = await startWithGoogle({
      client: fapiClient([otherSession, signedInSession]),
      signUp: { oauth: { oauth_google: { signedInSession: signedInSession.id } } },
    });
    const activation = holdRequests('post', '/v1/client/sessions/:id/touch');
    const { clerk, navigate, rerender } = await returnFromGoogle(fapi, first, { signInFallbackRedirectUrl: '/home' });
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    const sawStart = watchForHeading('Create your account');

    rerender(
      <SignUp
        key='remounted'
        {...PATH_ROUTING}
      />,
    );
    await tick();
    await tick();
    activation.release();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/home')));
    await tick();
    expect(clerk.session?.id).toBe(signedInSession.id);
    expect(activation.requests).toHaveLength(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(sawStart()).toBe(false);
  });

  it('shows the start form, not that session, when sign-up opens later on the sign-up the return left, as legacy does', async () => {
    const otherSession = fapiSession({ id: 'sess_other', user: fapiUser({ id: 'user_other' }) });
    const { fapi, first } = await startWithGoogle({
      client: fapiClient([otherSession, signedInSession]),
      signUp: { oauth: { oauth_google: { signedInSession: signedInSession.id } } },
    });
    first.unmount();
    resetAuthSignals();
    fapi.signUp.returnFromOAuth();
    window.history.replaceState(null, '', '/sign-up');

    const { clerk, navigate } = await renderWithClerk(<SignUp {...PATH_ROUTING} />, {
      signInFallbackRedirectUrl: '/home',
    });

    expect(await screen.findByText('Something went wrong. Please try again.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(clerk.session?.id).toBe(otherSession.id);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows the organization task in the same card when the session already signed in to the Google account has one', async () => {
    const pendingSession = fapiSession({
      ...signedInSession,
      status: 'pending',
      tasks: [{ key: 'choose-organization' }],
    });
    const otherSession = fapiSession({ id: 'sess_other', user: fapiUser({ id: 'user_other' }) });
    const { fapi, first } = await startWithGoogle({
      client: fapiClient([otherSession, pendingSession]),
      signUp: { oauth: { oauth_google: { signedInSession: pendingSession.id } } },
    });

    const { clerk, navigate } = await returnFromGoogle(fapi, first, { signInFallbackRedirectUrl: '/home' });

    expect(await screen.findByRole('heading', { name: 'Create organization' })).toBeInTheDocument();
    expect(clerk.session?.id).toBe(pendingSession.id);
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('running the Protect check after the return', () => {
  it('runs the Protect check the sign-up still has after the return, then continues', async () => {
    const { fapi, first } = await startWithGoogle({
      environment: socialEnvironment({ attributes: { username: { enabled: true, required: true } } }),
      signUp: { protectChecks: 1, oauth: { oauth_google: { emailAddress: EMAIL } } },
    });

    await returnFromGoogle(fapi, first);

    expect(await screen.findByRole('heading', { name: 'Verifying your request' })).toBeInTheDocument();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'I am human' }));
    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(fapi.signUp.proofTokens).toEqual(['proof_ptk_1']);
  });

  it('runs the Protect check raised on the return from Google, then completes the sign-up', async () => {
    const { fapi, first } = await startWithGoogle({
      signUp: { protectChecks: 1, protectCheckOn: 'oauth_callback', oauth: { oauth_google: { emailAddress: EMAIL } } },
    });
    expect(fapi.client.sign_up?.protect_check).toBeNull();

    const { navigate } = await returnFromGoogle(fapi, first);

    expect(await screen.findByRole('heading', { name: 'Verifying your request' })).toBeInTheDocument();
    expect(fapi.client.sign_up?.missing_fields).toEqual(['protect_check']);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'I am human' }));

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(fapi.signUp.proofTokens).toEqual(['proof_ptk_1']);
    expect(fapi.client.sessions).toHaveLength(1);
  });

  it('signs in instead after the Protect check when the Google account already belongs to a user', async () => {
    const { fapi, first } = await startWithGoogle({
      signUp: { protectChecks: 1, oauth: { oauth_google: { existingUser: { emailAddress: EMAIL } } } },
    });

    const { navigate } = await returnFromGoogle(fapi, first, { signInFallbackRedirectUrl: '/home' });

    expect(await screen.findByRole('heading', { name: 'Verifying your request' })).toBeInTheDocument();
    expect(fapi.signUp.transfers).toHaveLength(0);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'I am human' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/home')));
    expect(fapi.signUp.proofTokens).toEqual(['proof_ptk_1']);
    expect(fapi.signUp.transfers).toHaveLength(1);
    expect(fapi.client.sessions).toHaveLength(1);
  });
});

describe('linking a provider the instance requires', () => {
  it('asks only for the provider the sign-up still needs on the continue screen', async () => {
    const provider = { enabled: true, authenticatable: true, logo_url: null };
    const { clerk, fapi, user } = await renderSignUp({
      environment: environment({
        user_settings: {
          social: {
            oauth_google: { ...provider, required: true, strategy: 'oauth_google', name: 'Google' },
            oauth_github: { ...provider, required: false, strategy: 'oauth_github', name: 'GitHub' },
          },
        },
      }),
    });
    const leave = vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});

    await submitStart(user);
    await enterCode(user);

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /GitHub/ })).toBeNull();

    await user.click(screen.getByRole('button', { name: /Google/ }));

    await waitFor(() => expect(leave).toHaveBeenCalled());
    expect(fapi.signUp.creations).toHaveLength(1);
    expect(fapi.signUp.updates.at(-1)?.get('strategy')).toBe('oauth_google');
  });

  it('offers the provider the sign-up still needs alongside legal consent', async () => {
    const { user } = await renderSignUpWithRouteProbe({
      environment: legalConsentEnvironment({ required: true }),
      client: signUpWithPassword,
    });

    await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
    await enterCode(user);

    expect(await screen.findByRole('checkbox')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Google/ })).toBeInTheDocument();
  });

  it('offers no provider when legal consent is all the sign-up needs', async () => {
    const { user } = await renderSignUpWithRouteProbe({
      environment: legalConsentEnvironment({ required: false }),
      client: signUpWithPassword,
    });

    await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
    await enterCode(user);

    expect(await screen.findByRole('heading', { name: 'Legal consent' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Google/ })).toBeNull();
  });

  it('asks for the required provider after the user signed up with another one', async () => {
    const github = { ...GOOGLE, strategy: 'oauth_github' as const, name: 'GitHub' };
    const { fapi, first } = await startWithGoogle(
      {
        environment: socialEnvironment({
          user_settings: { social: { oauth_google: { ...GOOGLE, required: true }, oauth_github: github } },
        }),
        signUp: { oauth: { oauth_github: { emailAddress: EMAIL } } },
      },
      undefined,
      /GitHub/,
    );

    await returnFromGoogle(fapi, first);

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Google/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /GitHub/ })).toBeNull();
  });

  it('offers Start over when the instance requires two providers a sign-up cannot both link', async () => {
    const github = { ...GOOGLE, strategy: 'oauth_github' as const, name: 'GitHub', required: true };
    const { user } = await renderSignUp({
      environment: socialEnvironment({
        user_settings: { social: { oauth_google: { ...GOOGLE, required: true }, oauth_github: github } },
      }),
    });

    await submitStart(user);
    await enterCode(user);

    expect(await screen.findByRole('button', { name: 'Start over' })).toBeInTheDocument();
  });
});
