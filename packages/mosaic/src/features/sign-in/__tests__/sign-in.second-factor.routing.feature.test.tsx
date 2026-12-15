import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { holdRequests } from '../../../__tests__/feature/fake-fapi';
import type { FakeSignInUser } from '../../../__tests__/feature/fake-fapi/sign-in';
import { fapiClient } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { SignIn, type SignInProps } from '../sign-in';
import {
  ACTIVATION,
  codeSent,
  EMAIL,
  enterSecondFactorCode,
  PASSWORD,
  passwordHeading,
  phoneCodeHeading,
  renderSignIn,
  sessionOf,
  startHeading,
  submitIdentifier,
  submitPassword,
  totpHeading,
  visit,
} from './sign-in.fixtures';

const PATH_ROUTING: SignInProps = { routing: 'path', path: '/sign-in' };

async function passwordFor(user: FakeSignInUser) {
  visit('/sign-in');
  const rendered = await renderSignIn(
    { signIn: { users: { [EMAIL]: { password: PASSWORD, ...user } } } },
    PATH_ROUTING,
  );
  await submitIdentifier(rendered.user);
  await passwordHeading();
  await submitPassword(rendered.user);
  return rendered;
}

async function reload(unmount: () => void, url?: string) {
  unmount();
  resetAuthSignals();
  if (url) {
    visit(url);
  }
  await renderWithClerk(<SignIn {...PATH_ROUTING} />);
}

describe('the second factor in path routing', () => {
  it('shows the second factor at /sign-in/factor-two and keeps it there until the session is active', async () => {
    const { user, navigate } = await passwordFor({ secondFactors: ['totp'] });
    await totpHeading();
    expect(window.location.pathname).toBe('/sign-in/factor-two');

    const activation = holdRequests('post', ACTIVATION);
    await enterSecondFactorCode(user);
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    expect(screen.getByRole('heading', { name: 'Two-step verification' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in/factor-two');

    activation.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(window.location.pathname).toBe('/sign-in/factor-two');
  });

  it('shows the code screen for the same sign-in after a reload and sends no second code', async () => {
    const { fapi, unmount } = await passwordFor({ secondFactors: ['phone_code'] });
    await phoneCodeHeading();
    await codeSent();

    await reload(unmount);

    expect(await phoneCodeHeading()).toBeInTheDocument();
    expect(await codeSent()).toBeDisabled();
    expect(window.location.pathname).toBe('/sign-in/factor-two');
    expect(fapi.signIn.creations).toHaveLength(1);
    expect(fapi.signIn.secondFactorPreparations).toHaveLength(1);
  });

  it('returns to the starting method after a reload on a method the user switched to', async () => {
    const { user, unmount } = await passwordFor({ secondFactors: ['totp', 'backup_code'] });
    await totpHeading();
    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    await user.click(await screen.findByRole('button', { name: 'Use a backup code' }));
    await screen.findByRole('heading', { name: 'Enter a backup code' });
    expect(window.location.pathname).toBe('/sign-in/factor-two');

    await reload(unmount);

    expect(await totpHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in/factor-two');
  });

  it('goes to /sign-in from Back, and shows the second factor again when the visitor returns to it', async () => {
    const { user, unmount } = await passwordFor({ secondFactors: ['totp'] });
    await totpHeading();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));

    await reload(unmount, '/sign-in/factor-two');

    expect(await totpHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in/factor-two');
  });
});

describe('opening /sign-in/factor-two with nothing pending', () => {
  const url = '/sign-in/factor-two';

  it('replaces it with start for a signed-out visitor', async () => {
    visit(`${url}?keep=1`);
    const entries = window.history.length;
    await renderSignIn({}, PATH_ROUTING);

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
    expect(window.location.search).toBe('?keep=1');
    expect(window.history.length).toBe(entries);
  });

  it('replaces it with start while the sign-in still needs its first factor', async () => {
    visit('/sign-in');
    const { user, unmount } = await renderSignIn({}, PATH_ROUTING);
    await submitIdentifier(user);
    await passwordHeading();

    await reload(unmount, url);

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
  });

  it('sends a signed-in visitor to the after-sign-in URL without showing the form, in multi-session mode too', async () => {
    visit(url);
    const { navigate } = await renderSignIn(
      { client: fapiClient([sessionOf('sess_existing', 'grace@example.com')]) },
      { ...PATH_ROUTING, fallbackRedirectUrl: '/welcome' },
    );

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading')).toBeNull();
  });
});
