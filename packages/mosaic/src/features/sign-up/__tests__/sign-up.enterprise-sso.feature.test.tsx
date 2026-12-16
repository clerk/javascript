import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { type FakeFapiSeed, serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiSignUp } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { useVirtualWrite } from '../../../routing/owner-registry';
import { REDIRECT_HOLD_MS } from '../../../utils/redirect';
import { SignUp, type SignUpProps } from '../sign-up';
import {
  continueButton,
  EMAIL,
  emailField,
  environment,
  legacyNextStepRoute,
  linkBack,
  OpenOnClick,
  passProtectCheck,
  renderSignUp,
  renderSignUpWithRouteProbe,
  submitStart,
  visitWithQuery,
} from './sign-up.fixtures';

const IDP_URL = 'https://idp.example/sso?strategy=enterprise_sso';
const START_FAILED = 'Enterprise SSO is not available for this domain.';

const oneConnection: FakeFapiSeed = {
  signUp: { enterpriseDomains: ['example.com'], oauth: { enterprise_sso: { emailAddress: EMAIL } } },
};
const startFails: FakeFapiSeed = {
  signUp: {
    enterpriseDomains: ['example.com'],
    enterpriseSsoRejected: { code: 'enterprise_sso_unavailable', message: START_FAILED },
  },
};

const starts = (fapi: ReturnType<typeof serveFapi>) =>
  [...fapi.signUp.creations, ...fapi.signUp.updates].filter(body => body.get('strategy') === 'enterprise_sso');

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
  seed: FakeFapiSeed = oneConnection,
  options?: NonNullable<Parameters<typeof renderWithClerk>[1]>['loadOptions'],
  props: SignUpProps = {},
) {
  const first = await renderSignUp(seed, props, options);
  const leave = vi.spyOn(first.clerk, '__internal_windowNavigate').mockImplementation(() => {});
  await submitStart(first.user);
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

async function arriveOnEnterpriseRoute(seed: FakeFapiSeed) {
  const fapi = serveFapi({
    environment: environment(),
    client: {
      ...fapiClient(),
      sign_up: fapiSignUp({ email_address: EMAIL, password_enabled: true }),
    },
    ...seed,
  });
  const view = await renderWithClerk(<OpenOnEnterpriseRoute />);
  const leave = vi.spyOn(view.clerk, '__internal_windowNavigate').mockImplementation(() => {});
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Open sign-up on the enterprise route' }));
  return { ...view, fapi, leave, user };
}

describe('submitting the form with an email that belongs to an enterprise connection', () => {
  it('keeps the form busy and sends the user to the identity provider from the sign-up they started', async () => {
    const { fapi, leave } = await submitEnterpriseEmail();

    await waitFor(() => expect(leave).toHaveBeenCalled());

    expect(String(leave.mock.calls[0][0])).toBe(IDP_URL);
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(continueButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('progressbar', { name: 'Loading…' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();
    expect(fapi.signUp.creations).toHaveLength(1);
    expect(starts(fapi)).toHaveLength(1);
    expect(starts(fapi)[0].get('redirect_url')).toBe(linkBack('sso-callback'));
    expect(fapi.signUp.creations[0].get('email_address')).toBe(EMAIL);
  });

  it('sends the oidcPrompt it was given with the redirect to the identity provider', async () => {
    const { fapi, leave } = await submitEnterpriseEmail(oneConnection, undefined, { oidcPrompt: 'login' });

    await waitFor(() => expect(leave).toHaveBeenCalled());

    expect(starts(fapi)[0].get('oidc_prompt')).toBe('login');
  });

  it('gives the form back with the email kept when the browser is still on the page, and starts again on the next Continue', async () => {
    const { fapi, leave, user } = await submitEnterpriseEmail();
    await waitFor(() => expect(leave).toHaveBeenCalled());

    await act(() => vi.advanceTimersByTimeAsync(REDIRECT_HOLD_MS));
    await waitFor(() => expect(continueButton()).not.toHaveAttribute('aria-busy', 'true'));

    expect(emailField()).toHaveValue(EMAIL);
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();
    expect(starts(fapi)).toHaveLength(1);

    await user.click(continueButton());

    await waitFor(() => expect(leave).toHaveBeenCalledTimes(2));
    expect(starts(fapi)).toHaveLength(2);
  });

  it('shows why the redirect could not start on the form', async () => {
    const { leave } = await submitEnterpriseEmail(startFails);

    expect(await screen.findByText(START_FAILED)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(emailField()).toHaveValue(EMAIL);
    expect(continueButton()).not.toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();
    expect(leave).not.toHaveBeenCalled();
  });
});

describe('submitting the continue form with an email that belongs to an enterprise connection', () => {
  async function openContinue(signUp: Parameters<typeof fapiSignUp>[0]) {
    const view = await renderSignUpWithRouteProbe({
      ...oneConnection,
      environment: environment({
        attributes: { email_address: { required: false }, phone_number: { enabled: true, required: false } },
      }),
      client: { ...fapiClient(), sign_up: fapiSignUp(signUp) },
    });
    const leave = vi.spyOn(view.clerk, '__internal_windowNavigate').mockImplementation(() => {});
    await view.user.click(screen.getByRole('button', { name: 'Open the continue route' }));
    await screen.findByRole('heading', { name: 'Fill in missing fields' });
    return { ...view, leave };
  }

  it('keeps the continue form busy while it sends the user to the identity provider, then gives it back', async () => {
    const { fapi, leave, user } = await openContinue({ password_enabled: true });

    await user.type(emailField(), EMAIL);
    await user.click(continueButton());
    await waitFor(() => expect(leave).toHaveBeenCalled());

    expect(String(leave.mock.calls[0][0])).toBe(IDP_URL);
    expect(screen.getByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(continueButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('progressbar', { name: 'Loading…' })).toBeNull();
    expect(fapi.signUp.creations).toHaveLength(0);
    expect(starts(fapi)).toHaveLength(1);

    await act(() => vi.advanceTimersByTimeAsync(REDIRECT_HOLD_MS));
    await waitFor(() => expect(continueButton()).not.toHaveAttribute('aria-busy', 'true'));

    expect(screen.getByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();
    expect(starts(fapi)).toHaveLength(1);
  });

  it('waits for Continue when sign-up opens on the continue form with the redirect still to start', async () => {
    const { fapi, leave, user } = await openContinue({
      email_address: EMAIL,
      password_enabled: true,
    });

    expect(leave).not.toHaveBeenCalled();
    expect(emailField()).toHaveValue('');

    await user.type(emailField(), EMAIL);
    await user.click(continueButton());

    await waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
    expect(starts(fapi)).toHaveLength(1);
  });
});

describe('arriving on the enterprise route with no form to hold', () => {
  it('shows the connection to choose, even when there is only one, and sends the user to it once picked, as legacy does', async () => {
    const { fapi, leave, user } = await arriveOnEnterpriseRoute(oneConnection);

    expect(await screen.findByRole('heading', { name: 'Choose an account' })).toBeInTheDocument();
    expect(leave).not.toHaveBeenCalled();
    expect(starts(fapi)).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: /^Acme SSO 1/ }));

    await waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
    expect(String(leave.mock.calls[0][0])).toBe(`${IDP_URL}&connection=entc_1`);
    expect(starts(fapi).map(body => body.get('enterprise_connection_id'))).toEqual(['entc_1']);
    expect(fapi.signUp.creations).toHaveLength(0);
  });
});

describe('opening the callback route on a sign-up that still needs enterprise SSO', () => {
  it('shows the connection to choose, even when there is only one, as legacy does', async () => {
    visitWithQuery('/sign-up/sso-callback');
    const fapi = serveFapi({
      environment: environment(),
      client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, password_enabled: true }) },
      ...oneConnection,
    });
    const { clerk } = await renderWithClerk(
      <OpenOnClick>
        <SignUp {...PATH_ROUTING} />
      </OpenOnClick>,
    );
    const leave = vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Open sign-up' }));

    expect(await screen.findByRole('heading', { name: 'Choose an account' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-up/enterprise-connections');
    expect(await legacyNextStepRoute(clerk.client!.signUp)).toBe('enterprise-connections');
    expect(leave).not.toHaveBeenCalled();
    expect(starts(fapi)).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: /^Acme SSO 1/ }));

    await waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
    expect(String(leave.mock.calls[0][0])).toBe(`${IDP_URL}&connection=entc_1`);
    expect(starts(fapi).map(body => body.get('enterprise_connection_id'))).toEqual(['entc_1']);
  });
});

describe('a Protect check on a sign-up that needs enterprise SSO', () => {
  it('runs the Protect check, then sends the user to the identity provider', async () => {
    const { fapi, leave, user } = await submitEnterpriseEmail({
      signUp: { ...oneConnection.signUp, protectChecks: 1 },
    });

    expect(await screen.findByRole('heading', { name: 'Verifying your request' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'I am human' }));

    await waitFor(() => expect(leave).toHaveBeenCalled());
    expect(String(leave.mock.calls[0][0])).toBe(IDP_URL);
    expect(starts(fapi)).toHaveLength(1);
    expect(fapi.signUp.proofTokens).toEqual(['proof_ptk_1']);
  });

  it('sends the user to the identity provider again when they start over with the browser still on the page', async () => {
    const { fapi, leave, user } = await submitEnterpriseEmail({
      signUp: { ...oneConnection.signUp, protectChecks: 1 },
    });
    await passProtectCheck(user);
    await waitFor(() => expect(leave).toHaveBeenCalledTimes(1));

    await act(() => vi.advanceTimersByTimeAsync(REDIRECT_HOLD_MS));
    await user.click(await screen.findByRole('button', { name: 'Start over' }));
    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    fapi.signUp.protectChecks = 2;
    await submitStart(user);
    await passProtectCheck(user);

    await waitFor(() => expect(leave).toHaveBeenCalledTimes(2));
    expect(starts(fapi)).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();
  });

  it('sends the user to the identity provider when they start over after a start that failed', async () => {
    const { fapi, leave, user } = await submitEnterpriseEmail({
      signUp: { ...startFails.signUp, protectChecks: 1 },
    });
    await passProtectCheck(user);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(START_FAILED));

    await user.click(screen.getByRole('button', { name: 'Start over' }));
    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    fapi.signUp.enterpriseSsoRejected = undefined;
    fapi.signUp.protectChecks = 2;
    await submitStart(user);
    await passProtectCheck(user);

    await waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
    expect(String(leave.mock.calls[0][0])).toBe(IDP_URL);
    expect(starts(fapi)).toHaveLength(2);
  });

  it('runs the Protect check raised on the return from the identity provider, then finishes the sign-up', async () => {
    const { fapi, leave, unmount } = await submitEnterpriseEmail(
      { signUp: { ...oneConnection.signUp, protectChecks: 1, protectCheckOn: 'oauth_callback' } },
      { signUpFallbackRedirectUrl: '/welcome' },
      PATH_ROUTING,
    );
    await waitFor(() => expect(leave).toHaveBeenCalled());
    const callback = new URL(starts(fapi)[0].get('redirect_url') ?? '');
    expect(callback.pathname).toBe('/sign-up/sso-callback');

    unmount();
    resetAuthSignals();
    fapi.signUp.returnFromOAuth();
    window.history.replaceState(null, '', `${callback.pathname}${callback.search}`);
    const { navigate } = await renderWithClerk(<SignUp {...PATH_ROUTING} />, {
      loadOptions: {
        signUpFallbackRedirectUrl: '/welcome',
      },
    });

    expect(await screen.findByRole('heading', { name: 'Verifying your request' })).toBeInTheDocument();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'I am human' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    expect(fapi.signUp.proofTokens).toEqual(['proof_ptk_1']);
    expect(fapi.client.sessions).toHaveLength(1);
    expect(window.location.pathname).not.toBe('/sign-up/sso-callback');
    expect(starts(fapi)).toHaveLength(1);
  });
});
