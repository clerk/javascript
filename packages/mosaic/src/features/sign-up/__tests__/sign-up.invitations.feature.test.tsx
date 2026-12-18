import { __internal_useClerkSignal } from '@clerk/shared/react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useInsertionEffect, useState } from 'react';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { type HeldRequests, holdRequests, serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiMembership, fapiOrganization, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { MosaicProvider } from '../../../mosaic-provider';
import { useVirtualWrite } from '../../../routing/owner-registry';
import { SignUp } from '../sign-up';
import {
  codeSent,
  continueButton,
  EMAIL,
  emailField,
  environment,
  PASSWORD,
  passwordField,
  renderSignUp,
  RouteProbe,
  SIGN_UP_SEGMENT,
  signedInSession,
  submitStart,
  visitWithQuery,
  watchFor,
  watchForHeading,
} from './sign-up.fixtures';

const INVALID_INVITATION =
  'This link is no longer valid or has already been used. Please start again or request a new link.';

afterEach(() => {
  window.history.replaceState(null, '', window.location.pathname);
});

function openInvitation(param: '__clerk_ticket' | '__clerk_invitation_token', ticket: string) {
  window.history.replaceState(null, '', `${window.location.pathname}?${param}=${ticket}`);
}

function openInvitationLink(ticket: string, rest = '') {
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}?__clerk_ticket=${ticket}&__clerk_status=sign_up${rest}`,
  );
}

function restrictedEnvironment(mode: 'restricted' | 'waitlist') {
  return environment({
    user_settings: {
      sign_up: { allowlist_only: false, progressive: true, captcha_enabled: false, mode, legal_consent_enabled: false },
    },
  });
}

function removeNavigationApi() {
  const navigation = Object.getOwnPropertyDescriptor(window, 'navigation');
  Object.defineProperty(window, 'navigation', { value: undefined, configurable: true });
  onTestFinished(() => {
    if (navigation) {
      Object.defineProperty(window, 'navigation', navigation);
    } else {
      Reflect.deleteProperty(window, 'navigation');
    }
  });
}

function watchForAddedText(text: string) {
  let seen = false;
  const inspect = (records: MutationRecord[]) => {
    seen ||= records.some(record => [...record.addedNodes].some(node => node.textContent?.includes(text)));
  };
  const observer = new MutationObserver(inspect);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => {
    inspect(observer.takeRecords());
    observer.disconnect();
    return seen;
  };
}

function Reopenable() {
  const [opened, setOpened] = useState(1);
  const write = useVirtualWrite();
  return (
    <>
      <SignUp key={opened} />
      <button
        type='button'
        onClick={() => {
          write(SIGN_UP_SEGMENT, []);
          setOpened(opened + 1);
        }}
      >
        Reopen sign-up
      </button>
    </>
  );
}

function AppReset() {
  const { signUp } = __internal_useClerkSignal('signUp');
  return (
    <button
      type='button'
      onClick={() => void signUp.reset()}
    >
      Reset the sign-up
    </button>
  );
}

function serveCompleteInvitation(mode: 'public' | 'restricted' | 'waitlist' = 'public') {
  openInvitation('__clerk_ticket', 'tkt_complete');
  return serveFapi({
    environment: environment({
      attributes: { password: { enabled: false } },
      user_settings: {
        sign_up: {
          allowlist_only: false,
          progressive: true,
          captcha_enabled: false,
          mode,
          legal_consent_enabled: false,
        },
      },
    }),
    signUp: { tickets: { tkt_complete: { emailAddress: EMAIL } } },
  });
}

describe('opening an invitation', () => {
  it('redeems an invitation, asks for the password it did not set, and completes', async () => {
    openInvitation('__clerk_ticket', 'tkt_invite');
    const { fapi, user, navigate } = await renderSignUp({
      signUp: { tickets: { tkt_invite: { emailAddress: EMAIL } } },
    });

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(fapi.signUp.creations).toHaveLength(1);
    expect(fapi.signUp.creations[0].get('strategy')).toBe('ticket');
    expect(fapi.signUp.creations[0].get('ticket')).toBe('tkt_invite');
    expect(fapi.signUp.preparations).toEqual([]);

    await user.type(passwordField(), PASSWORD);
    await user.click(continueButton());

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(fapi.signUp.updates[0].get('password')).toBe(PASSWORD);
    expect(fapi.client.sessions).toHaveLength(1);
    expect(window.location.search).not.toContain('__clerk_ticket');
  });

  it.each([
    { routing: 'virtual', page: '/app', props: {} },
    { routing: 'keyed virtual', page: '/app', props: { routingKey: 'sign-up' } },
    { routing: 'path', page: '/sign-up', props: { routing: 'path', path: '/sign-up' } },
  ] as const)('redeems an invitation a link carries in its hash, in $routing routing', async ({ page, props }) => {
    visitWithQuery(`${page}#/?__clerk_ticket=tkt_invite`);
    const { fapi } = await renderSignUp({ signUp: { tickets: { tkt_invite: { emailAddress: EMAIL } } } }, props);

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(fapi.signUp.creations.map(creation => creation.get('ticket'))).toEqual(['tkt_invite']);
  });

  it.each([
    { place: 'query', to: '/app?__clerk_ticket=tkt_invite' },
    { place: 'hash', to: '/app#/?__clerk_ticket=tkt_invite' },
  ])('redeems an invitation in the $place when the host updates the URL after rendering the page', async ({ to }) => {
    function SignUpPage() {
      useInsertionEffect(() => window.history.pushState(null, '', to), []);
      return <SignUp />;
    }
    visitWithQuery('/previous');
    const fapi = serveFapi({
      environment: environment(),
      signUp: { tickets: { tkt_invite: { emailAddress: EMAIL } } },
    });
    const { rerender } = await renderWithClerk(<div />);
    rerender(<SignUpPage />);

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(fapi.signUp.creations.map(creation => creation.get('ticket'))).toEqual(['tkt_invite']);
  });

  it.each([
    { routing: 'virtual', page: '/app', props: {}, reload: 'opens on start and redeems it again', redemptions: 2 },
    {
      routing: 'path',
      page: '/sign-up',
      props: { routing: 'path', path: '/sign-up' },
      reload: 'opens on continue and does not redeem it again',
      redemptions: 1,
    },
  ] as const)(
    'keeps the invitation in the URL on a restricted instance, so a reload in $routing routing $reload',
    async ({ page, props, redemptions }) => {
      window.history.replaceState(null, '', `${page}?__clerk_ticket=tkt_invite`);
      const { fapi, unmount } = await renderSignUp(
        {
          environment: restrictedEnvironment('restricted'),
          signUp: { tickets: { tkt_invite: { emailAddress: EMAIL } } },
        },
        props,
      );
      await screen.findByRole('heading', { name: 'Fill in missing fields' });

      unmount();
      resetAuthSignals();
      const sawRestricted = watchForHeading('Access restricted');
      await renderWithClerk(<SignUp {...props} />);

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      await waitFor(() => expect(sawRestricted()).toBe(false));
      expect(window.location.search).toContain('__clerk_ticket=tkt_invite');
      expect(fapi.signUp.creations.filter(body => body.get('strategy') === 'ticket')).toHaveLength(redemptions);
    },
  );

  it('redeems a ticket passed as __clerk_invitation_token', async () => {
    openInvitation('__clerk_invitation_token', 'tkt_token');
    const { fapi } = await renderSignUp({ signUp: { tickets: { tkt_token: { emailAddress: EMAIL } } } });

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(fapi.signUp.creations[0].get('ticket')).toBe('tkt_token');
  });

  it('redeems an invitation when another sign-up is already in progress', async () => {
    const fapi = serveFapi({ environment: environment(), signUp: { tickets: { tkt_new: { emailAddress: EMAIL } } } });
    await renderWithClerk(<Reopenable />);
    const user = userEvent.setup();
    await submitStart(user, 'bob@example.com');
    await screen.findByRole('heading', { name: 'Verify your email' });
    await codeSent();

    openInvitation('__clerk_ticket', 'tkt_new');
    await user.click(screen.getByRole('button', { name: 'Reopen sign-up' }));

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(fapi.signUp.creations).toHaveLength(2);
    expect(fapi.signUp.creations[1].get('ticket')).toBe('tkt_new');
  });

  it('redeems a second invitation while the first invitation is still unfinished', async () => {
    openInvitation('__clerk_ticket', 'tkt_first');
    const fapi = serveFapi({
      environment: environment(),
      signUp: { tickets: { tkt_first: { emailAddress: EMAIL }, tkt_second: { emailAddress: 'bob@example.com' } } },
    });
    await renderWithClerk(
      <>
        <Reopenable />
        <RouteProbe />
      </>,
    );
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Fill in missing fields' });

    openInvitation('__clerk_ticket', 'tkt_second');
    await user.click(screen.getByRole('button', { name: 'Reopen sign-up' }));

    await waitFor(() =>
      expect(fapi.signUp.creations.map(body => body.get('ticket'))).toEqual(['tkt_first', 'tkt_second']),
    );
    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(fapi.client.sign_up?.email_address).toBe('bob@example.com');

    await user.click(screen.getByRole('button', { name: 'Open the start route' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(emailField()).toHaveValue('bob@example.com');
  });

  it('lets an invitee through restricted mode, including back on the start form', async () => {
    openInvitation('__clerk_ticket', 'tkt_restricted');
    const fapi = serveFapi({
      environment: restrictedEnvironment('restricted'),
      signUp: { tickets: { tkt_restricted: { emailAddress: EMAIL } } },
    });
    await renderWithClerk(
      <>
        <SignUp />
        <RouteProbe />
      </>,
    );
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open the start route' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Access restricted' })).toBeNull();
    expect(emailField()).toHaveAttribute('aria-disabled', 'true');
    expect(fapi.signUp.creations).toHaveLength(1);
  });
});

describe('leaving the page an invitation opened', () => {
  it("sends the Sign in link with the invitation, as ui does, keeping the rest of the page's query", async () => {
    openInvitationLink('tkt_invite', '&redirect_url=%2Fdashboard&email_address=jane%40example.com');
    const { user, navigate } = await renderSignUp({ signUp: { tickets: { tkt_invite: { emailAddress: EMAIL } } } });
    await screen.findByRole('heading', { name: 'Fill in missing fields' });

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const [to] = navigate.mock.lastCall ?? [''];
    expect(to).toContain('/sign-in');
    expect(to).toContain('__clerk_ticket=tkt_invite');
    expect(decodeURIComponent(to)).toContain(`redirect_url=${window.location.origin}/dashboard`);
    expect(decodeURIComponent(to)).toContain('email_address=jane@example.com');
  });

  it('sends the Join waitlist link without what is left of a rejected invitation', async () => {
    openInvitationLink('tkt_unknown', '&redirect_url=%2Fdashboard');
    const { user, navigate } = await renderSignUp(
      { environment: restrictedEnvironment('waitlist') },
      {},
      { waitlistUrl: '/waitlist' },
    );
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(INVALID_INVITATION));

    await user.click(screen.getByRole('button', { name: 'Join waitlist' }));

    const [to] = navigate.mock.lastCall ?? [''];
    expect(to).toContain('/waitlist');
    expect(to).not.toContain('__clerk_');
    expect(decodeURIComponent(to)).toContain(`redirect_url=${window.location.origin}/dashboard`);
  });

  it('sends a task sign-in hosts without the invitation', async () => {
    openInvitationLink('tkt_complete');
    const { navigate } = await renderSignUp({
      environment: environment({ attributes: { password: { enabled: false } } }),
      signUp: { tickets: { tkt_complete: { emailAddress: EMAIL } }, sessionTasks: [{ key: 'setup-mfa' }] },
    });

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('tasks/setup-mfa')));
    const [to] = navigate.mock.lastCall ?? [''];
    expect(to).toContain('/sign-in');
    expect(to).not.toContain('__clerk_');
  });
});

describe('opening an invitation while signed in', () => {
  // Sign-up redeems on mount, so a client reload sent after that reaches FAPI after any redemption.
  async function signUpsCreatedBy(clerk: { client?: { reload: () => Promise<unknown> } }, hold: HeldRequests) {
    await clerk.client?.reload();
    hold.release();
    return hold.requests;
  }

  it('leaves for the after sign-up URL without redeeming it, in single-session mode', async () => {
    openInvitation('__clerk_ticket', 'tkt_complete');
    serveFapi({
      environment: environment({
        attributes: { password: { enabled: false } },
        auth_config: { single_session_mode: true },
      }),
      client: fapiClient([signedInSession]),
      signUp: { tickets: { tkt_complete: { emailAddress: EMAIL } } },
    });
    const creations = holdRequests('post', '/v1/client/sign_ups');
    const sawForm = watchForHeading('Create your account');
    const { clerk, navigate } = await renderWithClerk(<SignUp />, { signUpFallbackRedirectUrl: '/welcome' });

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));

    expect(await signUpsCreatedBy(clerk, creations)).toEqual([]);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(sawForm()).toBe(false);
  });

  it('shows the pending organization task without redeeming it', async () => {
    openInvitation('__clerk_ticket', 'tkt_invite');
    const acme = fapiOrganization({ id: 'org_1', name: 'Acme', slug: 'acme' });
    serveFapi({
      environment: environment(),
      client: fapiClient([
        fapiSession({
          id: 'sess_pending',
          user: fapiUser({ id: 'user_existing' }),
          status: 'pending',
          tasks: [{ key: 'choose-organization' }],
        }),
      ]),
      memberships: [fapiMembership(acme)],
      signUp: { tickets: { tkt_invite: { emailAddress: EMAIL } } },
    });
    const creations = holdRequests('post', '/v1/client/sign_ups');
    const { clerk } = await renderWithClerk(<SignUp />);

    expect(await screen.findByRole('button', { name: 'Acme' })).toBeInTheDocument();
    expect(await signUpsCreatedBy(clerk, creations)).toEqual([]);
  });
});

describe('opening an invitation that cannot be redeemed', () => {
  it.each([
    { kind: 'rejected', ticket: 'tkt_unknown', seed: {}, message: INVALID_INVITATION },
    {
      kind: 'expired',
      ticket: 'tkt_expired',
      seed: { signUp: { tickets: { tkt_expired: 'expired' as const } } },
      message: 'This link has expired. Please start again or request a new link.',
    },
  ])('shows an $kind invitation on the start form, then signs up normally', async ({ ticket, seed, message }) => {
    openInvitation('__clerk_ticket', ticket);
    const { fapi, user } = await renderSignUp(seed);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(fapi.signUp.creations).toHaveLength(1);
    expect(window.location.search).not.toContain('__clerk_ticket');
    expect(emailField()).not.toHaveAttribute('aria-disabled');

    await submitStart(user);

    expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    expect(fapi.signUp.creations).toHaveLength(2);
    expect(fapi.signUp.creations[1].get('strategy')).toBeNull();
    await codeSent();
  });

  it.each([
    { mode: 'restricted' as const, browser: 'any browser', prepare: () => undefined },
    { mode: 'waitlist' as const, browser: 'any browser', prepare: () => undefined },
    { mode: 'restricted' as const, browser: 'a browser without the Navigation API', prepare: removeNavigationApi },
  ])(
    'shows the restricted notice, never the form, when a rejected invitation opens in $mode mode in $browser',
    async ({ mode, prepare }) => {
      prepare();
      openInvitation('__clerk_ticket', 'tkt_unknown');
      const fapi = serveFapi({ environment: restrictedEnvironment(mode) });
      const sawForm = watchForHeading('Create your account');
      await renderWithClerk(<SignUp />);

      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(INVALID_INVITATION));
      expect(screen.getByRole('heading', { name: 'Access restricted' })).toBeInTheDocument();
      expect(sawForm()).toBe(false);
      expect(fapi.signUp.creations).toHaveLength(1);
      expect(window.location.search).not.toContain('__clerk_ticket');
    },
  );

  it.each(['__clerk_ticket', '__clerk_invitation_token'] as const)(
    'takes a rejected %s out of the URL with one replace through the host router, and keeps the rest of the query',
    async param => {
      const page = window.location.pathname;
      window.history.replaceState(null, '', `${page}?${param}=tkt_unknown&plan=pro`);
      const replace = vi.fn((url: string) => window.history.replaceState(null, '', url));
      serveFapi({ environment: environment() });
      await renderWithClerk(
        <MosaicProvider routing={{ adapter: { replace } }}>
          <SignUp />
        </MosaicProvider>,
      );

      expect(await screen.findByText(INVALID_INVITATION)).toBeInTheDocument();
      expect(replace.mock.calls).toEqual([[`${page}?plan=pro`]]);
    },
  );

  it('leaves a normal start form when the rejected invitation follows an unfinished one', async () => {
    openInvitation('__clerk_ticket', 'tkt_first');
    const fapi = serveFapi({ environment: environment(), signUp: { tickets: { tkt_first: { emailAddress: EMAIL } } } });
    await renderWithClerk(<Reopenable />);
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Fill in missing fields' });

    openInvitation('__clerk_ticket', 'tkt_unknown');
    const sawLockedEmail = watchFor(
      () => screen.queryByRole('textbox', { name: 'Email address' })?.getAttribute('aria-disabled') === 'true',
    );
    await user.click(screen.getByRole('button', { name: 'Reopen sign-up' }));

    expect(await screen.findByText(INVALID_INVITATION)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(emailField()).not.toHaveAttribute('aria-disabled');
    expect(sawLockedEmail()).toBe(false);

    await user.type(passwordField(), PASSWORD);
    await user.click(continueButton());

    expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    expect(fapi.signUp.creations).toHaveLength(3);
    expect(fapi.signUp.creations[2].get('strategy')).toBeNull();
    expect(fapi.signUp.updates).toHaveLength(0);
    await codeSent();
  });

  it('clears a rejected invitation error once the user submits the start form', async () => {
    openInvitation('__clerk_ticket', 'tkt_unknown');
    const { user } = await renderSignUp();
    await screen.findByText(INVALID_INVITATION);

    await user.type(emailField(), EMAIL);
    await user.type(passwordField(), 'a');
    await user.click(continueButton());

    await waitFor(() => expect(screen.queryByText(INVALID_INVITATION)).toBeNull());
  });

  it('replaces the form with the blocked notice when redeeming the invitation is blocked', async () => {
    openInvitation('__clerk_ticket', 'tkt_invite');
    await renderSignUp({
      signUp: {
        tickets: { tkt_invite: { emailAddress: EMAIL } },
        blocked: { trace_id: 'trace_123', title: 'Request blocked', description: 'Contact support.' },
      },
    });

    expect(await screen.findByRole('heading', { name: 'Request blocked' })).toBeInTheDocument();
    expect(screen.getByText('Contact support.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Email address' })).toBeNull();
    expect(window.location.search).not.toContain('__clerk_ticket');
  });
});

describe('going back to the start form after opening an invitation', () => {
  it('keeps the invitation when the user goes back to the start form', async () => {
    openInvitation('__clerk_ticket', 'tkt_back');
    const fapi = serveFapi({ environment: environment(), signUp: { tickets: { tkt_back: { emailAddress: EMAIL } } } });
    const { navigate } = await renderWithClerk(
      <>
        <SignUp />
        <RouteProbe />
      </>,
    );
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Fill in missing fields' });

    await user.click(screen.getByRole('button', { name: 'Open the start route' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(emailField()).toHaveValue(EMAIL);
    expect(emailField()).toHaveAttribute('aria-disabled', 'true');
    await user.type(passwordField(), PASSWORD);
    await user.click(continueButton());

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(fapi.signUp.creations).toHaveLength(1);
    expect(fapi.signUp.updates[0].get('password')).toBe(PASSWORD);
    expect(fapi.signUp.updates[0].get('email_address')).toBeNull();
  });

  it('sends a prefilled value for an optional field the start form does not show', async () => {
    openInvitation('__clerk_ticket', 'tkt_back');
    const fapi = serveFapi({ environment: environment(), signUp: { tickets: { tkt_back: { emailAddress: EMAIL } } } });
    const { navigate } = await renderWithClerk(
      <>
        <SignUp initialValues={{ firstName: 'Alice' }} />
        <RouteProbe />
      </>,
    );
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Fill in missing fields' });
    await user.click(screen.getByRole('button', { name: 'Open the start route' }));
    await screen.findByRole('heading', { name: 'Create your account' });
    expect(screen.queryByRole('textbox', { name: 'First name' })).toBeNull();

    await user.type(passwordField(), PASSWORD);
    await user.click(continueButton());

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(fapi.signUp.updates[0].get('first_name')).toBe('Alice');
  });

  it('finishes from the start form in restricted mode without ever showing the restricted notice', async () => {
    openInvitation('__clerk_ticket', 'tkt_restricted');
    serveFapi({
      environment: restrictedEnvironment('restricted'),
      signUp: { tickets: { tkt_restricted: { emailAddress: EMAIL } } },
    });
    const sawRestricted = watchForAddedText('Access restricted');
    const { navigate } = await renderWithClerk(
      <>
        <SignUp />
        <RouteProbe />
      </>,
    );
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Fill in missing fields' });
    await user.click(screen.getByRole('button', { name: 'Open the start route' }));
    await screen.findByRole('heading', { name: 'Create your account' });

    await user.type(passwordField(), PASSWORD);
    await user.click(continueButton());

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(sawRestricted()).toBe(false);
  });

  it('keeps the invitation when the user goes back from choosing an enterprise connection', async () => {
    openInvitation('__clerk_ticket', 'tkt_sso');
    const { fapi, user } = await renderSignUp({
      signUp: {
        tickets: { tkt_sso: { emailAddress: EMAIL } },
        enterpriseDomains: ['example.com'],
        enterpriseConnectionCount: 2,
      },
    });
    await screen.findByRole('heading', { name: 'Choose an account' });

    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Email address' })).toBeNull();
    await user.type(passwordField(), PASSWORD);
    await user.click(continueButton());

    expect(await screen.findByRole('heading', { name: 'Choose an account' })).toBeInTheDocument();
    expect(fapi.signUp.creations).toHaveLength(1);
    expect(fapi.signUp.updates.map(body => body.get('password'))).toContain(PASSWORD);
  });

  it('starts a new sign-up when a later visit has no ticket in the URL', async () => {
    openInvitation('__clerk_ticket', 'tkt_abandoned');
    const fapi = serveFapi({
      environment: environment(),
      signUp: { tickets: { tkt_abandoned: { emailAddress: EMAIL } } },
    });
    await renderWithClerk(<Reopenable />);
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Fill in missing fields' });

    window.history.replaceState(null, '', window.location.pathname);
    await user.click(screen.getByRole('button', { name: 'Reopen sign-up' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(emailField()).not.toHaveAttribute('aria-disabled');
    await user.clear(emailField());
    await submitStart(user, 'bob@example.com');

    expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    expect(fapi.signUp.creations).toHaveLength(2);
    expect(fapi.signUp.creations[1].get('email_address')).toBe('bob@example.com');
    expect(fapi.signUp.updates).toHaveLength(0);
    await codeSent();
  });
});

describe('signing up after the app resets the sign-up an invitation started', () => {
  it.each([
    { mode: 'restricted', instance: () => restrictedEnvironment('restricted') },
    { mode: 'waitlist', instance: () => restrictedEnvironment('waitlist') },
    { mode: 'public', instance: () => environment() },
  ])('sends the invitation with the new sign-up in $mode mode', async ({ instance }) => {
    openInvitation('__clerk_ticket', 'tkt_reset');
    const fapi = serveFapi({ environment: instance(), signUp: { tickets: { tkt_reset: { emailAddress: EMAIL } } } });
    const sawError = watchFor(() => screen.queryAllByRole('alert').some(alert => alert.textContent !== ''));
    const { navigate } = await renderWithClerk(
      <>
        <SignUp />
        <AppReset />
      </>,
    );
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Fill in missing fields' });

    await user.click(screen.getByRole('button', { name: 'Reset the sign-up' }));
    await screen.findByRole('heading', { name: 'Create your account' });
    await user.type(passwordField(), PASSWORD);
    await user.click(continueButton());

    await waitFor(() => expect(fapi.signUp.creations).toHaveLength(2));
    expect(fapi.signUp.creations[1].get('strategy')).toBe('ticket');
    expect(fapi.signUp.creations[1].get('ticket')).toBe('tkt_reset');
    expect(fapi.signUp.creations[1].get('password')).toBe(PASSWORD);
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(fapi.client.sessions).toHaveLength(1);
    expect(sawError()).toBe(false);
  });

  it('keeps the invited email on the start form, locked', async () => {
    openInvitation('__clerk_ticket', 'tkt_reset');
    serveFapi({ environment: environment(), signUp: { tickets: { tkt_reset: { emailAddress: EMAIL } } } });
    await renderWithClerk(
      <>
        <SignUp />
        <AppReset />
      </>,
    );
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Fill in missing fields' });

    await user.click(screen.getByRole('button', { name: 'Reset the sign-up' }));
    await screen.findByRole('heading', { name: 'Create your account' });

    expect(emailField()).toHaveValue(EMAIL);
    expect(emailField()).toHaveAttribute('aria-disabled', 'true');
  });

  it('offers no other channel for the phone code', async () => {
    openInvitation('__clerk_ticket', 'tkt_reset');
    serveFapi({
      environment: environment({
        attributes: {
          phone_number: {
            enabled: true,
            verifications: ['phone_code'],
            used_for_first_factor: true,
            first_factors: ['phone_code'],
            channels: ['sms', 'whatsapp'],
          },
        },
      }),
      signUp: { tickets: { tkt_reset: { emailAddress: EMAIL } } },
    });
    await renderWithClerk(
      <>
        <SignUp />
        <AppReset />
      </>,
    );
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Fill in missing fields' });

    await user.click(screen.getByRole('button', { name: 'Reset the sign-up' }));
    await screen.findByRole('heading', { name: 'Create your account' });

    expect(screen.queryByRole('button', { name: /WhatsApp/ })).toBeNull();
  });
});

describe('when the invitation is all the sign-up needs', () => {
  it('keeps the loading screen up until it leaves, without showing the form or redeeming twice', async () => {
    const fapi = serveCompleteInvitation();
    const hold = holdRequests('post', '/v1/client/sessions/:id/touch');
    const sawForm = watchForHeading('Create your account');
    const { navigate } = await renderWithClerk(<SignUp />);

    await waitFor(() => expect(hold.requests).toHaveLength(1));
    expect(screen.queryByRole('heading', { name: 'Create your account' })).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Loading…' })).toBeInTheDocument();
    hold.release();

    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    expect(sawForm()).toBe(false);
    expect(fapi.signUp.creations).toHaveLength(1);
    expect(fapi.client.sessions).toHaveLength(1);
    expect(window.location.search).not.toContain('__clerk_ticket');
  });

  it('shows why on the start form, with the way to sign in, when the new session cannot be activated', async () => {
    const fapi = serveCompleteInvitation();
    const hold = holdRequests('post', '/v1/client/sessions/:id/touch');
    const { navigate } = await renderWithClerk(<SignUp />);

    await waitFor(() => expect(hold.requests).toHaveLength(1));
    hold.fail('form_param_invalid', 'The session could not be activated.');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The session could not be activated.'));
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading…' })).toBeNull();
    expect(continueButton()).not.toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
    expect(fapi.signUp.creations).toHaveLength(1);
  });

  it.each(['restricted', 'waitlist'] as const)(
    'shows why on the restricted notice, as a visit without the invitation does, when the new session cannot be activated in %s mode',
    async mode => {
      const fapi = serveCompleteInvitation(mode);
      const hold = holdRequests('post', '/v1/client/sessions/:id/touch');
      const { navigate } = await renderWithClerk(<SignUp />);

      await waitFor(() => expect(hold.requests).toHaveLength(1));
      hold.fail('form_param_invalid', 'The session could not be activated.');

      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The session could not be activated.'));
      expect(screen.getByRole('heading', { name: 'Access restricted' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Create your account' })).toBeNull();
      expect(screen.queryByRole('progressbar', { name: 'Loading…' })).toBeNull();
      expect(navigate).not.toHaveBeenCalled();
      expect(fapi.signUp.creations).toHaveLength(1);
      expect(window.location.search).not.toContain('__clerk_ticket');
    },
  );
});
