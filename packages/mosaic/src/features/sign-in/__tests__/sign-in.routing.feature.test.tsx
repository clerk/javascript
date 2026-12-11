import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { holdRequests } from '../../../__tests__/feature/fake-fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { SignIn, type SignInProps } from '../sign-in';
import {
  ACTIVATION,
  EMAIL,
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
