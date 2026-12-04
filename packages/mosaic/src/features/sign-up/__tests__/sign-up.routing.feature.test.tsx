import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { holdRequests } from '../../../__tests__/feature/fake-fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import type { RoutingMode } from '../../../routing/use-mosaic-location';
import { SignUp, type SignUpProps } from '../sign-up';
import {
  codeSent,
  EMAIL,
  emailField,
  enterCode,
  passwordField,
  renderSignUp,
  submitStart,
  visitWithQuery,
} from './sign-up.fixtures';

const ACTIVATION = '/v1/client/sessions/:id/touch';
const ACTIVATION_ERROR = 'The session could not be activated.';

const MODES: Array<{ routing: RoutingMode; page: string; props: SignUpProps }> = [
  { routing: 'virtual', page: '/app', props: {} },
  { routing: 'path', page: '/sign-up', props: { routing: 'path', path: '/sign-up' } },
  { routing: 'hash', page: '/app', props: { routing: 'hash' } },
  { routing: 'query', page: '/app', props: { routing: 'query' } },
];

const URL_MODES = MODES.filter(({ routing }) => routing !== 'virtual');

describe('reloading on the code screen', () => {
  it.each(URL_MODES)('shows the code screen and sends no second code, in $routing routing', async ({ page, props }) => {
    visitWithQuery(page);
    const { fapi, user, unmount } = await renderSignUp({}, props);
    await submitStart(user);
    await codeSent();
    const verifyUrl = window.location.href;

    unmount();
    resetAuthSignals();
    await renderWithClerk(<SignUp {...props} />);

    expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    expect(await codeSent()).toBeDisabled();
    expect(window.location.href).toBe(verifyUrl);
    expect(fapi.signUp.preparations).toEqual(['email_code']);
  });
});

describe('going back from the code screen', () => {
  it.each(URL_MODES)(
    'shows the form with the address kept and the password empty, in $routing routing',
    async ({ page, props }) => {
      visitWithQuery(page);
      const { user } = await renderSignUp({}, props);
      await submitStart(user);
      await codeSent();

      act(() => window.history.back());

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(emailField()).toHaveValue(EMAIL);
      expect(passwordField()).toHaveValue('');
    },
  );
});

describe('opening a route the sign-up does not allow', () => {
  it('replaces the code route with the start route when there is no sign-up, in path routing', async () => {
    visitWithQuery('/sign-up/verify-email-address?keep=1');
    const entries = window.history.length;
    await renderSignUp({}, { routing: 'path', path: '/sign-up' });

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Verify your email' })).toBeNull();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-up'));
    expect(window.location.search).toBe('?keep=1');
    expect(window.history.length).toBe(entries);
  });
});

describe('opening sign-up on a sign-up that is already complete', () => {
  it.each(MODES)(
    'activates the session once behind the loading screen, in $routing routing',
    async ({ page, props }) => {
      visitWithQuery(page);
      const { fapi, user, navigate, rerender } = await renderSignUp({}, props, {
        signUpFallbackRedirectUrl: '/welcome',
      });
      const failed = holdRequests('post', ACTIVATION);
      await submitStart(user);
      await enterCode(user);
      await waitFor(() => expect(failed.requests).toHaveLength(1));
      failed.fail('form_param_invalid', ACTIVATION_ERROR);
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ACTIVATION_ERROR));

      const retry = holdRequests('post', ACTIVATION);
      rerender(<span />);
      rerender(<SignUp {...props} />);

      expect(await screen.findByRole('progressbar', { name: 'Loading…' })).toBeInTheDocument();
      await waitFor(() => expect(retry.requests).toHaveLength(1));
      expect(screen.queryByRole('heading', { name: 'Verify your email' })).toBeNull();
      retry.release();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      expect(retry.requests).toHaveLength(1);
      expect(fapi.signUp.preparations).toEqual(['email_code']);
      expect(fapi.client.sessions).toHaveLength(1);
    },
  );
});
