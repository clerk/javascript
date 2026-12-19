import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { holdRequests, signInCodeFor } from '../../../__tests__/feature/fake-fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { SignIn } from '../sign-in';
import type { SignInProps } from '../sign-in.types';
import {
  ACTIVATION,
  codeSent,
  EMAIL,
  EMAIL_CODE_USERS,
  emailCodeHeading,
  enterCode,
  helpHeading,
  methodsHeading,
  PASSWORD,
  passwordHeading,
  renderSignIn,
  startHeading,
  submitIdentifier,
  submitPassword,
  visit,
} from './sign-in.fixtures';

const PATH_ROUTING: SignInProps = { routing: 'path', path: '/sign-in' };

describe('reloading on the password screen', () => {
  it('shows the password screen for the same sign-in and sends nothing new, in path routing', async () => {
    visit('/sign-in');
    const { user, fapi, unmount } = await renderSignIn({}, PATH_ROUTING);
    await submitIdentifier(user);
    await passwordHeading();
    expect(window.location.pathname).toBe('/sign-in/factor-one');

    unmount();
    resetAuthSignals();
    await renderWithClerk(<SignIn {...PATH_ROUTING} />);

    expect(await passwordHeading()).toBeInTheDocument();
    expect(screen.getByText(EMAIL)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in/factor-one');
    expect(fapi.signIn.creations).toHaveLength(1);
  });
});

describe('finishing on the password screen', () => {
  it('keeps the password screen and its route until the session is active, in path routing', async () => {
    visit('/sign-in');
    const { user, navigate } = await renderSignIn({}, PATH_ROUTING);
    await submitIdentifier(user);
    await passwordHeading();
    const activation = holdRequests('post', ACTIVATION);
    await submitPassword(user);
    await waitFor(() => expect(activation.requests).toHaveLength(1));

    expect(screen.queryByRole('heading', { name: 'Sign in to Acme' })).toBeNull();
    expect(window.location.pathname).toBe('/sign-in/factor-one');

    activation.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(window.location.pathname).toBe('/sign-in/factor-one');
  });
});

describe('opening the password screen with no sign-in', () => {
  it('replaces it with start, in path routing', async () => {
    visit('/sign-in/factor-one?keep=1');
    const entries = window.history.length;
    await renderSignIn({}, PATH_ROUTING);

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
    expect(window.location.search).toBe('?keep=1');
    expect(window.history.length).toBe(entries);
  });
});

describe('opening a route sign-in does not have', () => {
  it('shows start and replaces the route, in path routing', async () => {
    visit('/sign-in/unknown');
    const entries = window.history.length;
    await renderSignIn({}, PATH_ROUTING);

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
    expect(window.history.length).toBe(entries);
  });
});

describe('going back to the password screen after signing in', () => {
  it.each([
    ['a password', {}],
    ['an email code', { signIn: { users: EMAIL_CODE_USERS } }],
  ])('shows a screen, not a blank page, after signing in with %s, in path routing', async (method, seed) => {
    visit('/sign-in');
    const { user, navigate, unmount } = await renderSignIn(seed, PATH_ROUTING);
    await submitIdentifier(user);
    if (method === 'a password') {
      await passwordHeading();
      await submitPassword(user);
    } else {
      await enterCode(user);
    }
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));

    unmount();
    await renderWithClerk(<SignIn {...PATH_ROUTING} />);

    expect(await screen.findByRole('heading')).toBeInTheDocument();
  });

  it.todo('shows start with an empty field, not the finished sign-in, in path routing');

  it.todo('shows start, not the password screen, after signing in with an email or SMS code, in path routing');

  it.todo('signs in again with the password after signing out without a reload and going back, in path routing');
});

describe('going back from the password screen', () => {
  it('shows start with an empty field, and a new submit starts a new sign-in, in path routing', async () => {
    visit('/sign-in');
    const { user, fapi } = await renderSignIn({}, PATH_ROUTING);
    await submitIdentifier(user);
    await passwordHeading();

    act(() => window.history.back());

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
    expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue('');

    await submitIdentifier(user);

    expect(await passwordHeading()).toBeInTheDocument();
    expect(fapi.signIn.creations).toHaveLength(2);
  });
});

describe('reloading on the code screen', () => {
  it('shows the code screen for the same sign-in and sends no second code, in path routing', async () => {
    visit('/sign-in');
    const { user, fapi, unmount } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } }, PATH_ROUTING);
    await submitIdentifier(user);
    await codeSent();
    expect(window.location.pathname).toBe('/sign-in/factor-one');

    unmount();
    resetAuthSignals();
    await renderWithClerk(<SignIn {...PATH_ROUTING} />);

    expect(await emailCodeHeading()).toBeInTheDocument();
    expect(await codeSent()).toBeDisabled();
    expect(window.location.pathname).toBe('/sign-in/factor-one');
    expect(fapi.signIn.creations).toHaveLength(1);
    expect(fapi.signIn.preparations).toHaveLength(1);
  });

  it('returns to the first email and sends it a new code after a switch to a second email, in path routing', async () => {
    const SECOND_EMAIL = 'ada.work@example.com';
    visit('/sign-in');
    const { user, fapi, unmount } = await renderSignIn(
      { signIn: { users: { [EMAIL]: { firstFactors: ['email_code'], emails: [EMAIL, SECOND_EMAIL] } } } },
      PATH_ROUTING,
    );
    await submitIdentifier(user);
    await codeSent();
    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    await user.click(await screen.findByRole('button', { name: `Email code to ${SECOND_EMAIL}` }));
    await waitFor(() => expect(fapi.signIn.preparations).toHaveLength(2));

    unmount();
    resetAuthSignals();
    const { navigate } = await renderWithClerk(<SignIn {...PATH_ROUTING} />);

    expect(await screen.findByText(EMAIL)).toBeInTheDocument();
    await enterCode(user, signInCodeFor('idn_sign_in_email'));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  });
});

describe('going back from the code screen', () => {
  it('shows start with an empty field, and a new submit sends a code for a new sign-in, in path routing', async () => {
    visit('/sign-in');
    const { user, fapi } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } }, PATH_ROUTING);
    await submitIdentifier(user);
    await codeSent();

    act(() => window.history.back());

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
    expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue('');

    await submitIdentifier(user);

    expect(await emailCodeHeading()).toBeInTheDocument();
    await codeSent();
    expect(fapi.signIn.preparations.map(({ signInId }) => signInId)).toEqual(['sia_identifier_1', 'sia_identifier_2']);
  });
});

describe('switching methods in path routing', () => {
  const MULTI_METHOD_USERS = {
    [EMAIL]: { password: PASSWORD, firstFactors: ['password', 'email_code'] as const },
  };

  it('keeps /sign-in/factor-one through the list, a switched method and help, and a reload returns to the starting method', async () => {
    visit('/sign-in');
    const { user, unmount } = await renderSignIn({ signIn: { users: MULTI_METHOD_USERS } }, PATH_ROUTING);
    await submitIdentifier(user);
    await passwordHeading();
    expect(window.location.pathname).toBe('/sign-in/factor-one');

    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    expect(await methodsHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in/factor-one');

    await user.click(screen.getByRole('button', { name: 'Get help' }));
    expect(await helpHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in/factor-one');

    await user.click(screen.getByRole('button', { name: 'Back' }));
    await methodsHeading();
    await user.click(screen.getByRole('button', { name: `Email code to ${EMAIL}` }));
    expect(await emailCodeHeading()).toBeInTheDocument();
    await codeSent();
    expect(window.location.pathname).toBe('/sign-in/factor-one');

    unmount();
    resetAuthSignals();
    await renderWithClerk(<SignIn {...PATH_ROUTING} />);

    expect(await passwordHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in/factor-one');
  });

  it('leaves factor-one on browser Back from the methods list', async () => {
    visit('/sign-in');
    const { user } = await renderSignIn({ signIn: { users: MULTI_METHOD_USERS } }, PATH_ROUTING);
    await submitIdentifier(user);
    await passwordHeading();

    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    expect(await methodsHeading()).toBeInTheDocument();

    act(() => window.history.back());

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
  });
});
