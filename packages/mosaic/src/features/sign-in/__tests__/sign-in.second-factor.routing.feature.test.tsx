import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { holdRequests } from '../../../__tests__/feature/fake-fapi';
import type { FakeSignInUser } from '../../../__tests__/feature/fake-fapi/sign-in';
import { fapiClient } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { SignIn } from '../sign-in';
import type { SignInProps } from '../sign-in.types';
import {
  ACTIVATION,
  codeSent,
  EMAIL,
  emailCodeHeading,
  enterSecondFactorCode,
  NEW_DEVICE_NOTICE,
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
const NEW_DEVICE = { secondFactors: ['email_code'], newDevice: 'needs_client_trust' } as const satisfies FakeSignInUser;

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
  return renderWithClerk(<SignIn {...PATH_ROUTING} />);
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

  it('sends the first email address a new code after a reload on the second, since FAPI names only the strategy, and signs in with it', async () => {
    const workEmail = 'ada.work@example.com';
    const { user, fapi, unmount } = await passwordFor({ secondFactors: ['email_code'], emails: [EMAIL, workEmail] });
    await emailCodeHeading();
    await codeSent();
    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    await user.click(await screen.findByRole('button', { name: `Email code to ${workEmail}` }));
    await waitFor(() => expect(fapi.signIn.secondFactorPreparations).toHaveLength(2));

    const { navigate } = await reload(unmount);

    expect(await emailCodeHeading()).toBeInTheDocument();
    expect(screen.getByText(EMAIL)).toBeInTheDocument();
    await waitFor(() =>
      expect(fapi.signIn.secondFactorPreparations.map(({ identificationId }) => identificationId)).toEqual([
        'idn_sign_in_email',
        'idn_sign_in_email_2',
        'idn_sign_in_email',
      ]),
    );

    await codeSent();
    await enterSecondFactorCode(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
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

describe('the new-device check in path routing', () => {
  it('shows the check at /sign-in/client-trust, and a reload shows it again and sends no second code', async () => {
    const { fapi, unmount } = await passwordFor(NEW_DEVICE);
    await emailCodeHeading();
    await codeSent();
    expect(window.location.pathname).toBe('/sign-in/client-trust');

    await reload(unmount);

    expect(await emailCodeHeading()).toBeInTheDocument();
    expect(screen.getByText(NEW_DEVICE_NOTICE)).toBeInTheDocument();
    expect(await codeSent()).toBeDisabled();
    expect(window.location.pathname).toBe('/sign-in/client-trust');
    expect(fapi.signIn.secondFactorPreparations).toHaveLength(1);
  });

  it('shows the check at /sign-in/factor-two when it comes as a second factor, and a reload sends no second code', async () => {
    const { fapi, unmount } = await passwordFor({ ...NEW_DEVICE, newDevice: 'needs_second_factor' });
    await emailCodeHeading();
    await codeSent();
    expect(window.location.pathname).toBe('/sign-in/factor-two');

    await reload(unmount);

    expect(await emailCodeHeading()).toBeInTheDocument();
    expect(screen.getByText(NEW_DEVICE_NOTICE)).toBeInTheDocument();
    expect(await codeSent()).toBeDisabled();
    expect(fapi.signIn.secondFactorPreparations).toHaveLength(1);
  });

  it('moves a visit to /sign-in/factor-two to the check the sign-in is waiting on', async () => {
    const { fapi, unmount } = await passwordFor(NEW_DEVICE);
    await emailCodeHeading();
    await codeSent();

    await reload(unmount, '/sign-in/factor-two');

    expect(await emailCodeHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in/client-trust'));
    expect(fapi.signIn.secondFactorPreparations).toHaveLength(1);
  });
});

describe('mounting again on a finished sign-in, as a Next page does while the session activates', () => {
  it.each([
    ['/sign-in/factor-two', { secondFactors: ['totp'] }],
    ['/sign-in/client-trust', NEW_DEVICE],
  ] as const)('keeps %s, shows loading and does not navigate a second time', async (url, secondFactor) => {
    const { user, navigate, unmount } = await passwordFor(secondFactor);
    await waitFor(() => expect(window.location.pathname).toBe(url));
    await screen.findByRole('textbox', { name: 'Verification code' });
    if (secondFactor.secondFactors[0] !== 'totp') {
      await codeSent();
    }
    await enterSecondFactorCode(user);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));

    unmount();
    const remounted = await renderWithClerk(<SignIn {...PATH_ROUTING} />);

    expect(await screen.findByRole('progressbar', { name: 'Loading…' })).toBeInTheDocument();
    expect(window.location.pathname).toBe(url);
    expect(remounted.navigate).not.toHaveBeenCalled();
  });
});

describe.each(['/sign-in/factor-two', '/sign-in/client-trust'])('opening %s with nothing pending', url => {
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
