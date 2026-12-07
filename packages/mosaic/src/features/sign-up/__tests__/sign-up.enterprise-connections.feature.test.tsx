import { act, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { type FakeFapiSeed, serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiSignUp } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { clear, click, query, type } from '../../../__tests__/testing';
import { useVirtualWrite } from '../../../routing/owner-registry';
import { REDIRECT_HOLD_MS } from '../../../utils/redirect';
import { SignUp, type SignUpProps } from '../sign-up';
import {
  codeSent,
  continueButton,
  EMAIL,
  emailField,
  environment,
  linkBack,
  OTHER_EMAIL,
  passProtectCheck,
  PASSWORD,
  passwordField,
  renderSignUp,
  renderSignUpWithRouteProbe,
  RouteProbe,
  submitStart,
  visitWithQuery,
  watchFor,
  watchForHeading,
} from './sign-up.fixtures';

const GENERIC_ERROR = 'Something went wrong. Please try again.';
const FEATURE_OFF = 'This feature is not enabled on this instance.';
const NOT_ACTIVE = 'This enterprise connection is not active.';

const severalConnections = {
  enterpriseDomains: ['example.com'],
  enterpriseConnectionCount: 2,
  oauth: { enterprise_sso: { emailAddress: EMAIL } },
};

const starts = (fapi: ReturnType<typeof serveFapi>) =>
  [...fapi.signUp.creations, ...fapi.signUp.updates].filter(body => body.get('strategy') === 'enterprise_sso');

const chooser = () => query.heading.wait('Choose an account');
function countChoosers() {
  const choosers = new Set<HTMLElement>();
  const stop = watchFor(() => {
    const shown = query.heading.maybe('Choose an account');
    if (shown) {
      choosers.add(shown);
    }
    return false;
  });
  return () => {
    stop();
    return choosers.size;
  };
}
const connection = (number: number) => screen.getByRole('button', { name: new RegExp(`^Acme SSO ${number}`) });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

const TEST_PAGE = window.location.pathname;

const PATH_ROUTING = { routing: 'path', path: '/sign-up' } as const;

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, '', TEST_PAGE);
});

async function submitEnterpriseEmail(
  signUp: FakeFapiSeed['signUp'] = severalConnections,
  options?: Parameters<typeof renderWithClerk>[1],
  props: SignUpProps = {},
) {
  const first = await renderSignUp({ signUp }, props, options);
  const leave = vi.spyOn(first.clerk, '__internal_windowNavigate').mockImplementation(() => {});
  await submitStart();
  return { ...first, leave };
}

function OpenOnEnterpriseRoute() {
  const write = useVirtualWrite();
  const [opened, setOpened] = useState(false);
  return opened ? (
    <SignUp />
  ) : (
    <button
      type='button'
      onClick={() => {
        write('/sign-up', ['enterprise-connections']);
        setOpened(true);
      }}
    >
      Open sign-up on the enterprise route
    </button>
  );
}

async function arriveOnEnterpriseRoute(signUp: FakeFapiSeed['signUp'] = severalConnections) {
  const fapi = serveFapi({
    environment: environment(),
    client: {
      ...fapiClient(),
      sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }),
    },
    signUp,
  });
  const view = await renderWithClerk(<OpenOnEnterpriseRoute />);
  const leave = vi.spyOn(view.clerk, '__internal_windowNavigate').mockImplementation(() => {});
  await click(query.button('Open sign-up on the enterprise route'));
  return { ...view, fapi, leave };
}

describe('choosing between several enterprise connections', () => {
  it('shows the connections after Continue when the email domain has several', async () => {
    const { fapi, leave } = await submitEnterpriseEmail();

    expect(await chooser()).toBeInTheDocument();
    expect(connection(1)).toBeInTheDocument();
    expect(connection(2)).toBeInTheDocument();
    expect(leave).not.toHaveBeenCalled();
    expect(starts(fapi)).toHaveLength(1);
    expect(starts(fapi)[0].has('enterprise_connection_id')).toBe(false);
    expect(fapi.signUp.creations).toHaveLength(1);
  });

  it('shows the connections when sign-up arrives on the enterprise route', async () => {
    const { fapi, leave } = await arriveOnEnterpriseRoute();

    expect(await chooser()).toBeInTheDocument();
    expect(connection(1)).toBeInTheDocument();
    expect(connection(2)).toBeInTheDocument();
    expect(query.button.maybe('Start over')).toBeNull();
    expect(leave).not.toHaveBeenCalled();
    expect(starts(fapi)).toHaveLength(0);
  });

  it('sends the user to the chosen connection once, with its button busy, then gives the chooser back', async () => {
    const { fapi, leave } = await submitEnterpriseEmail();
    await chooser();

    await click(connection(2));
    await waitFor(() => expect(leave).toHaveBeenCalled());

    expect(String(leave.mock.calls[0][0])).toBe('https://idp.example/sso?strategy=enterprise_sso&connection=entc_2');
    expect(connection(2)).toHaveAttribute('aria-busy', 'true');
    expect(connection(1)).toBeDisabled();
    const chosen = starts(fapi).at(-1);
    expect(chosen?.get('enterprise_connection_id')).toBe('entc_2');
    expect(chosen?.get('redirect_url')).toBe(linkBack('sso-callback'));
    expect(starts(fapi)).toHaveLength(2);
    expect(fapi.signUp.creations).toHaveLength(1);

    await act(() => vi.advanceTimersByTimeAsync(REDIRECT_HOLD_MS));
    await waitFor(() => expect(connection(2)).not.toHaveAttribute('aria-busy', 'true'));

    expect(connection(1)).toBeEnabled();
    expect(query.heading('Choose an account')).toBeInTheDocument();
    expect(query.button.maybe('Start over')).toBeNull();
    expect(starts(fapi)).toHaveLength(2);
  });

  it('shows why the chosen connection could not start on the chooser, and lets the user pick another', async () => {
    const { leave } = await submitEnterpriseEmail({
      ...severalConnections,
      enterpriseSsoRejected: { connectionId: 'entc_1', code: 'enterprise_connection_not_active', message: NOT_ACTIVE },
    });
    await chooser();

    await click(connection(1));

    expect(await screen.findByText(NOT_ACTIVE)).toBeInTheDocument();
    expect(query.heading('Choose an account')).toBeInTheDocument();
    expect(leave).not.toHaveBeenCalled();

    await click(connection(2));

    await waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
  });

  it('finishes the sign-up when the user comes back from the chosen connection and passes the Protect check raised there', async () => {
    const { fapi, leave, unmount } = await submitEnterpriseEmail(
      { ...severalConnections, protectChecks: 1, protectCheckOn: 'oauth_callback' },
      { signUpFallbackRedirectUrl: '/welcome' },
      PATH_ROUTING,
    );
    await chooser();
    await click(connection(1));
    await waitFor(() => expect(leave).toHaveBeenCalled());
    const callback = new URL(starts(fapi).at(-1)?.get('redirect_url') ?? '');
    expect(callback.pathname).toBe('/sign-up/sso-callback');

    unmount();
    resetAuthSignals();
    fapi.signUp.returnFromOAuth();
    window.history.replaceState(null, '', `${callback.pathname}${callback.search}`);
    const { navigate } = await renderWithClerk(<SignUp {...PATH_ROUTING} />, {
      signUpFallbackRedirectUrl: '/welcome',
    });
    await passProtectCheck();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    expect(fapi.client.sessions).toHaveLength(1);
    expect(starts(fapi)).toHaveLength(2);
  });

  it('clears the password when the user gets back to the form without pressing Back', async () => {
    await renderSignUpWithRouteProbe({ signUp: severalConnections });
    await submitStart();
    await chooser();

    await click(query.button('Open the start route'));

    expect(await query.heading.wait('Create your account')).toBeInTheDocument();
    expect(emailField()).toHaveValue(EMAIL);
    expect(passwordField()).toHaveValue('');
  });

  it('clears a password typed again when the route moves to the chooser and back', async () => {
    await renderSignUpWithRouteProbe({ signUp: severalConnections });
    await submitStart();
    await chooser();
    await click(query.button('Open the start route'));
    await type(PASSWORD, await screen.findByLabelText('Password', { selector: 'input' }));

    await click(query.button('Open the enterprise connections route'));
    expect(await chooser()).toBeInTheDocument();
    await click(query.button('Open the start route'));

    expect(await query.heading.wait('Create your account')).toBeInTheDocument();
    expect(emailField()).toHaveValue(EMAIL);
    expect(passwordField()).toHaveValue('');
  });

  it('goes back to the form with the email kept and the password cleared, and shows the chooser again on Continue', async () => {
    const { fapi, leave } = await submitEnterpriseEmail();
    await chooser();

    await click(query.button('Back'));

    expect(await query.heading.wait('Create your account')).toBeInTheDocument();
    expect(emailField()).toHaveValue(EMAIL);
    expect(passwordField()).toHaveValue('');
    expect(query.progressbar.maybe('Loading…')).toBeNull();
    expect(starts(fapi)).toHaveLength(1);

    await type(PASSWORD, passwordField());
    await click(continueButton());

    expect(await chooser()).toBeInTheDocument();
    expect(starts(fapi)).toHaveLength(2);
    expect(leave).not.toHaveBeenCalled();
  });

  it("leaves no chooser behind in the browser's history after its Back", async () => {
    visitWithQuery('/sign-up');
    await renderSignUp({ signUp: severalConnections }, { routing: 'path', path: '/sign-up' });
    await submitStart();
    await chooser();
    await click(query.button('Back'));
    expect(await query.heading.wait('Create your account')).toBeInTheDocument();

    const popped = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    window.history.back();
    await act(() => popped);

    expect(window.location.pathname).toBe('/sign-up');
    expect(await query.heading.wait('Create your account')).toBeInTheDocument();
    expect(query.button.maybe('Start over')).toBeNull();
  });

  it('shows the chooser again on Continue after Back when a Protect check comes first each time', async () => {
    const { fapi, leave } = await submitEnterpriseEmail({ ...severalConnections, protectChecks: 1 });
    await passProtectCheck();
    await chooser();

    await click(query.button('Back'));
    expect(await query.heading.wait('Create your account')).toBeInTheDocument();
    fapi.signUp.protectChecks = 2;
    await type(PASSWORD, passwordField());
    await click(continueButton());
    await passProtectCheck();

    expect(await chooser()).toBeInTheDocument();
    expect(query.button.maybe('Start over')).toBeNull();
    expect(starts(fapi)).toHaveLength(2);
    expect(leave).not.toHaveBeenCalled();
  });

  it('starts enterprise SSO again after the user leaves the chooser without pressing Back', async () => {
    const { clerk, fapi } = await renderSignUpWithRouteProbe({
      signUp: { ...severalConnections, protectChecks: 1 },
    });
    const leave = vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});
    await submitStart();
    await passProtectCheck();
    await chooser();

    await click(query.button('Open the start route'));
    expect(await query.heading.wait('Create your account')).toBeInTheDocument();
    fapi.signUp.protectChecks = 2;
    await type(PASSWORD, passwordField());
    await click(continueButton());
    await passProtectCheck();

    await waitFor(() => expect(starts(fapi)).toHaveLength(2));
    expect(await chooser()).toBeInTheDocument();
    expect(leave).not.toHaveBeenCalled();
  });

  it('goes from the protect check to the chooser without showing another screen first', async () => {
    await renderSignUpWithRouteProbe({
      signUp: { ...severalConnections, protectChecks: 1 },
    });
    await submitStart();
    const sawStartOver = watchForHeading('Something went wrong');
    await passProtectCheck();

    expect(await chooser()).toBeInTheDocument();
    expect(sawStartOver()).toBe(false);
  });

  it('shows a fresh chooser once, not the one from the earlier visit, when enterprise SSO starts again', async () => {
    const { clerk, fapi } = await renderSignUpWithRouteProbe({
      signUp: { ...severalConnections, protectChecks: 1 },
    });
    vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});
    await submitStart();
    await passProtectCheck();
    await chooser();
    await click(screen.getByRole('button', { name: 'Open the start route' }));
    await screen.findByRole('heading', { name: 'Create your account' });
    fapi.signUp.protectChecks = 2;
    await type(PASSWORD, passwordField());
    await click(continueButton());
    const choosers = countChoosers();
    await passProtectCheck();
    await waitFor(() => expect(starts(fapi)).toHaveLength(2));
    await chooser();

    expect(choosers()).toBe(1);
  });
});

describe('a Protect check before the chooser under path routing', () => {
  async function reachProtectCheck() {
    visitWithQuery('/sign-up');
    const view = await submitEnterpriseEmail({ ...severalConnections, protectChecks: 1 }, undefined, PATH_ROUTING);
    await screen.findByRole('button', { name: 'I am human' });
    return view;
  }

  it('goes to the chooser without showing another screen first', async () => {
    const { fapi } = await reachProtectCheck();
    const sawStartOver = watchForHeading('Something went wrong');
    await passProtectCheck();

    expect(await chooser()).toBeInTheDocument();
    expect(sawStartOver()).toBe(false);
    expect(starts(fapi)).toHaveLength(1);
  });

  it("goes back to the form with the browser's Back, then shows one fresh chooser on Continue", async () => {
    const { fapi } = await reachProtectCheck();
    await passProtectCheck();
    await chooser();

    const popped = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    window.history.back();
    await act(() => popped);
    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();

    fapi.signUp.protectChecks = 2;
    await type(PASSWORD, passwordField());
    await click(continueButton());
    await screen.findByRole('button', { name: 'I am human' });
    const choosers = countChoosers();
    await passProtectCheck();
    await waitFor(() => expect(starts(fapi)).toHaveLength(2));
    await chooser();

    expect(choosers()).toBe(1);
  });
});

describe("the browser's Back on a sign-up that needs enterprise SSO", () => {
  async function pressBrowserBack() {
    const popped = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    window.history.back();
    await act(() => popped);
  }

  it('does not send the user to the identity provider again when it opens an old step', async () => {
    visitWithQuery('/sign-up');
    const { fapi, leave } = await submitEnterpriseEmail(
      { enterpriseDomains: ['acme.test'], oauth: { enterprise_sso: { emailAddress: OTHER_EMAIL } } },
      undefined,
      PATH_ROUTING,
    );
    await codeSent();
    await click(screen.getByRole('button', { name: /Edit/ }));
    await screen.findByRole('heading', { name: 'Create your account' });
    await clear(emailField());
    await type(OTHER_EMAIL, emailField());
    await type(PASSWORD, passwordField());
    await click(continueButton());
    await waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
    await act(() => vi.advanceTimersByTimeAsync(REDIRECT_HOLD_MS));

    await pressBrowserBack();

    expect(await screen.findByRole('button', { name: 'Start over' })).toBeInTheDocument();
    expect(leave).toHaveBeenCalledTimes(1);
    expect(starts(fapi)).toHaveLength(1);
  });

  it('returns to the form from the chooser shown after an unfinished return from the identity provider', async () => {
    visitWithQuery('/identity-provider');
    window.history.pushState(null, '', '/sign-up/sso-callback');
    serveFapi({
      environment: environment(),
      client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }) },
      signUp: severalConnections,
    });
    await renderWithClerk(<SignUp {...PATH_ROUTING} />);
    expect(await chooser()).toBeInTheDocument();

    await pressBrowserBack();

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-up');
  });
});

describe('when the connections cannot be listed', () => {
  it('shows why on the form after Continue', async () => {
    const { leave } = await submitEnterpriseEmail({
      ...severalConnections,
      enterpriseConnectionListing: 'feature_not_enabled',
    });

    expect(await screen.findByText(FEATURE_OFF)).toBeInTheDocument();
    expect(query.heading('Create your account')).toBeInTheDocument();
    expect(emailField()).toHaveValue(EMAIL);
    expect(leave).not.toHaveBeenCalled();
  });

  it('offers Start over with the reason on arrival', async () => {
    await arriveOnEnterpriseRoute({
      ...severalConnections,
      enterpriseConnectionListing: 'feature_not_enabled',
    });

    expect(await query.button.wait('Start over')).toBeInTheDocument();
    expect(query.alert()).toHaveTextContent(FEATURE_OFF);
    expect(query.heading.maybe('Choose an account')).toBeNull();

    await click(query.button('Start over'));

    expect(await query.heading.wait('Create your account')).toBeInTheDocument();
  });

  it('leaves the reason behind when the route moves from the enterprise route to the form', async () => {
    serveFapi({
      environment: environment(),
      client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }) },
      signUp: { ...severalConnections, enterpriseConnectionListing: 'feature_not_enabled' },
    });
    await renderWithClerk(
      <>
        <OpenOnEnterpriseRoute />
        <RouteProbe />
      </>,
    );
    await click(screen.getByRole('button', { name: 'Open sign-up on the enterprise route' }));
    expect(await screen.findByText(FEATURE_OFF)).toBeInTheDocument();

    await click(screen.getByRole('button', { name: 'Open the start route' }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.queryByText(FEATURE_OFF)).toBeNull();
  });

  it('offers Start over with a generic error when the list comes back empty, since no FAPI error names a reason', async () => {
    await arriveOnEnterpriseRoute({ ...severalConnections, enterpriseConnectionListing: 'empty' });

    expect(await query.button.wait('Start over')).toBeInTheDocument();
    expect(query.alert()).toHaveTextContent(GENERIC_ERROR);
    expect(query.heading.maybe('Choose an account')).toBeNull();
  });
});
