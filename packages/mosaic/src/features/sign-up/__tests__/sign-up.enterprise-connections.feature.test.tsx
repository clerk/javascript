import { act, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { type FakeFapiSeed, serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiSignUp } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { click, query, type } from '../../../__tests__/testing';
import { useVirtualWrite } from '../../../routing/owner-registry';
import { REDIRECT_HOLD_MS } from '../../../utils/redirect';
import { SignUp } from '../sign-up';
import {
  continueButton,
  EMAIL,
  emailField,
  environment,
  passProtectCheck,
  PASSWORD,
  passwordField,
  renderSignUp,
  renderSignUpWithRouteProbe,
  submitStart,
  visitWithQuery,
} from './sign-up.fixtures';

const SEVERAL_CONNECTIONS = 'An enterprise connection ID is required when the domain has several connections.';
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
const connection = (number: number) => screen.getByRole('button', { name: new RegExp(`^Acme SSO ${number}`) });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, '', window.location.pathname);
});

async function submitEnterpriseEmail(
  signUp: FakeFapiSeed['signUp'] = severalConnections,
  options?: Parameters<typeof renderWithClerk>[1],
) {
  const first = await renderSignUp({ signUp }, {}, options);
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
    expect(starts(fapi)).toHaveLength(1);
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
    expect(new URL(chosen?.get('redirect_url') ?? '').searchParams.get('__clerk_mosaic_sign_up')).toBe('sso-callback');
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
    );
    await chooser();
    await click(connection(1));
    await waitFor(() => expect(leave).toHaveBeenCalled());
    const callback = new URL(starts(fapi).at(-1)?.get('redirect_url') ?? '');

    unmount();
    resetAuthSignals();
    fapi.signUp.returnFromOAuth();
    window.history.replaceState(null, '', `${callback.pathname}${callback.search}`);
    const { navigate } = await renderWithClerk(<SignUp />, { signUpFallbackRedirectUrl: '/welcome' });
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

  it('offers Start over with the reason when the list comes back empty', async () => {
    await arriveOnEnterpriseRoute({ ...severalConnections, enterpriseConnectionListing: 'empty' });

    expect(await query.button.wait('Start over')).toBeInTheDocument();
    expect(query.alert()).toHaveTextContent(SEVERAL_CONNECTIONS);
    expect(query.heading.maybe('Choose an account')).toBeNull();
  });
});
