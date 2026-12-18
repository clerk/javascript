import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { holdRequests } from '../../../__tests__/feature/fake-fapi';
import type { FakeSignInOAuthAccount } from '../../../__tests__/feature/fake-fapi/sign-in';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { SignIn } from '../sign-in';
import type { SignInProps } from '../sign-in.types';
import {
  ACTIVATION,
  EMAIL,
  googleButton,
  methodsHeading,
  newPasswordHeading,
  PASSWORD,
  renderSignIn,
  returnFromGoogle,
  socialEnvironment,
  startHeading,
  startWithGoogle,
  submitIdentifier,
  totpHeading,
  visit,
} from './sign-in.fixtures';

const PATH_ROUTING: SignInProps = { routing: 'path', path: '/sign-in' };
const SIGN_UPS = '/v1/client/sign_ups';

const returning = (account: FakeSignInOAuthAccount, users = {}) => ({
  signIn: { users: { [EMAIL]: { password: PASSWORD, ...users } }, oauth: { oauth_google: account } },
});

const absolute = (path: string) => `${window.location.origin}${path}`;

async function startOnPath(account: FakeSignInOAuthAccount, users = {}, props: SignInProps = {}) {
  visit('/sign-in');
  return startWithGoogle(returning(account, users), { ...PATH_ROUTING, ...props });
}

describe('social sign-in in path routing', () => {
  it('sends the provider back to /sign-in/sso-callback with the redirect URLs', async () => {
    visit('/sign-in?redirect_url=%2Fdashboard');

    const { fapi } = await startWithGoogle(returning({ identifier: EMAIL }), {
      ...PATH_ROUTING,
      fallbackRedirectUrl: '/home',
    });

    expect(fapi.signIn.creations[0].get('redirect_url')).toBe(
      `${absolute('/sign-in/sso-callback')}?sign_in_fallback_redirect_url=${encodeURIComponent(absolute('/home'))}&redirect_url=${encodeURIComponent(absolute('/dashboard'))}`,
    );
    expect(fapi.signIn.creations[0].get('action_complete_redirect_url')).toBe(absolute('/dashboard'));
  });

  it('opens on the providers at /sign-in/factor-one for a user with Google alone, and again after a reload', async () => {
    visit('/sign-in');
    const { user, unmount } = await renderSignIn(
      { environment: socialEnvironment(), signIn: { users: { [EMAIL]: { firstFactors: ['oauth_google'] } } } },
      PATH_ROUTING,
    );
    await submitIdentifier(user);
    await methodsHeading();
    expect(window.location.pathname).toBe('/sign-in/factor-one');

    unmount();
    resetAuthSignals();
    await renderWithClerk(<SignIn {...PATH_ROUTING} />);

    expect(await methodsHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in/factor-one');
  });

  it('holds start with Google pending at /sign-in/sso-callback until the session is active', async () => {
    const started = await startOnPath({ identifier: EMAIL });
    const activation = holdRequests('post', ACTIVATION);

    const { navigate } = await returnFromGoogle(started, PATH_ROUTING);

    await waitFor(() => expect(activation.requests).toHaveLength(1));
    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'Sign in to Acme' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading…' })).toBeNull();
    expect(window.location.pathname).toBe('/sign-in/sso-callback');
    activation.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(window.location.pathname).toBe('/sign-in/sso-callback');
  });

  it('replaces the return with /sign-in/factor-two when the account has a second factor', async () => {
    const started = await startOnPath({ identifier: EMAIL }, { secondFactors: ['totp'] });
    const entries = window.history.length;

    await returnFromGoogle(started, PATH_ROUTING);

    expect(await totpHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in/factor-two');
    expect(window.history.length).toBe(entries);
  });

  it('replaces the return with /sign-in/reset-password when the account needs a new password', async () => {
    const started = await startOnPath({ identifier: EMAIL }, { requiresNewPassword: true });
    const entries = window.history.length;

    await returnFromGoogle(started, PATH_ROUTING);

    expect(await newPasswordHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in/reset-password');
    expect(window.history.length).toBe(entries);
  });

  it('finishes the same return after a reload on /sign-in/sso-callback', async () => {
    const started = await startOnPath({ identifier: EMAIL });
    const firstActivation = holdRequests('post', ACTIVATION, {}, { once: true });
    const first = await returnFromGoogle(started, PATH_ROUTING);
    await waitFor(() => expect(firstActivation.requests).toHaveLength(1));

    first.unmount();
    resetAuthSignals();
    firstActivation.release();
    const { navigate } = await renderWithClerk(<SignIn {...PATH_ROUTING} />);

    expect(window.location.pathname).toBe('/sign-in/sso-callback');
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading', { name: 'Sign in to Acme' })).toBeNull();
    expect(started.fapi.signIn.creations).toHaveLength(1);
  });

  it('does not settle the return again when sign-in mounts again while the session activates', async () => {
    const started = await startOnPath({ newUser: { emailAddress: 'new@example.com' } });
    const landing = Promise.withResolvers<void>();
    const routerPush = vi.fn(() => landing.promise);
    const { rerender, fapi } = await returnFromGoogle(started, PATH_ROUTING, { routerPush });
    // Mounts again once `setActive` reaches its navigation. A Next.js catch-all page can mount it again earlier, while
    // the activation request is in flight. The next test covers that the return still settles once then, but the card
    // does not hold there. Rendering the component from a layout avoids that mount.
    await waitFor(() => expect(routerPush).toHaveBeenCalled());
    const transfer = holdRequests('post', SIGN_UPS);
    const activation = holdRequests('post', ACTIVATION);

    rerender(
      <SignIn
        key='again'
        {...PATH_ROUTING}
      />,
    );

    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    expect(window.location.pathname).toBe('/sign-in/sso-callback');
    expect(transfer.requests).toHaveLength(0);
    expect(activation.requests).toHaveLength(0);
    expect(fapi.signIn.transfers).toHaveLength(1);
    transfer.release();
    activation.release();
    landing.resolve();
  });

  it('does not settle the return again when sign-in mounts again before the session starts activating', async () => {
    const started = await startOnPath({ identifier: EMAIL });
    const activation = holdRequests('post', ACTIVATION);
    const { rerender, navigate } = await returnFromGoogle(started, PATH_ROUTING);
    await waitFor(() => expect(activation.requests).toHaveLength(1));

    rerender(
      <SignIn
        key='again'
        {...PATH_ROUTING}
      />,
    );
    activation.release();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(activation.requests).toHaveLength(1);
  });

  it('sends a visit to /sign-in/sso-callback with nothing to settle to start', async () => {
    visit('/sign-in/sso-callback');
    const { fapi, navigate } = await renderSignIn({ environment: socialEnvironment() }, PATH_ROUTING);

    expect(await startHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in');
    expect(screen.getByRole('alert')).toHaveTextContent('');
    expect(fapi.signIn.creations).toHaveLength(0);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows the refused return on /sign-in and starts the sign-in over', async () => {
    const started = await startOnPath({ error: { code: 'user_banned', message: 'This account has been banned.' } });

    const { fapi } = await returnFromGoogle(started, PATH_ROUTING);

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('This account has been banned.'));
    expect(window.location.pathname).toBe('/sign-in');
    expect(fapi.signIn.creations).toHaveLength(2);
  });

  it("settles a return that arrives on ui's /sign-in#/sso-callback", async () => {
    const started = await startOnPath({ identifier: EMAIL }, { secondFactors: ['totp'] });
    started.unmount();
    resetAuthSignals();
    started.fapi.signIn.returnFromOAuth();
    visit('/sign-in#/sso-callback');

    await renderWithClerk(<SignIn {...PATH_ROUTING} />);

    expect(await totpHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in/factor-two');
  });
});
