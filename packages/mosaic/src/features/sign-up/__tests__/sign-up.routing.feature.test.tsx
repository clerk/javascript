import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { holdRequests, serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiSignUp } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { MosaicProvider } from '../../../mosaic-provider';
import type { RoutingMode } from '../../../routing/use-mosaic-location';
import { AUTHENTICATOR_ENABLED, setUpAuthenticator, setupMfaHeading } from '../../sign-in/__tests__/sign-in.fixtures';
import { SignUp, type SignUpProps } from '../sign-up';
import {
  codeSent,
  continueButton,
  EMAIL,
  emailField,
  enterCode,
  environment,
  lateHostRouter,
  legacyNextStepRoute,
  mfaSignUpEnvironment,
  OTHER_EMAIL,
  PASSWORD,
  passwordField,
  renderSignUp,
  submitStart,
  visitWithQuery,
  watchForHeading,
} from './sign-up.fixtures';

const ACTIVATION = '/v1/client/sessions/:id/touch';
const ACTIVATION_ERROR = 'The session could not be activated.';

const MODES: Array<{ routing: RoutingMode; page: string; props: SignUpProps }> = [
  { routing: 'virtual', page: '/app', props: {} },
  { routing: 'path', page: '/sign-up', props: { routing: 'path', path: '/sign-up' } },
];

const URL_MODES = MODES.filter(({ routing }) => routing !== 'virtual');

const linkSent = () => screen.findByRole('button', { name: /^Resend \(\d+\)$/ });

const DASHBOARD = encodeURIComponent(`${window.location.origin}/dashboard`);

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

describe('sending an email link', () => {
  const byLink = () =>
    environment({ attributes: { email_address: { required: true, verifications: ['email_link'] } } });

  it.each([
    { ...MODES[0], link: `/app?redirect_url=${DASHBOARD}&l.sign-up=verify` },
    { ...MODES[1], link: `/sign-up/verify?redirect_url=${DASHBOARD}` },
  ])('sends a link to the verify route, in $routing routing', async ({ page, props, link }) => {
    visitWithQuery(`${page}?redirect_url=%2Fdashboard`);
    const { fapi, user } = await renderSignUp({ environment: byLink() }, props);
    await submitStart(user);

    expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    await linkSent();
    expect(fapi.signUp.emailLinkRedirectUrl).toBe(`${window.location.origin}${link}`);
  });

  it.each(URL_MODES)(
    'activates the sign-up the opened link completed and leaves, in $routing routing',
    async ({ page, props }) => {
      visitWithQuery(`${page}?redirect_url=%2Fdashboard`);
      const { fapi, user, unmount } = await renderSignUp({ environment: byLink() }, props);
      await submitStart(user);
      await screen.findByRole('heading', { name: 'Verify your email' });
      await linkSent();
      unmount();
      resetAuthSignals();

      const landing = new URL(fapi.signUp.openEmailLink());
      window.history.replaceState(null, '', `${landing.pathname}${landing.search}${landing.hash}`);
      const { navigate, clerk } = await renderWithClerk(<SignUp {...props} />);

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/dashboard')));
      expect(clerk.session?.id).toBe(fapi.client.sessions[0].id);
    },
  );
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

describe('going back after the email code', () => {
  const emailThenPhone = () =>
    environment({
      attributes: {
        phone_number: { enabled: true, required: true, verifications: ['phone_code'], verify_at_sign_up: true },
      },
    });

  it.each(URL_MODES)(
    'shows the form, not the finished email code, with no new history entry, in $routing routing',
    async ({ page, props }) => {
      visitWithQuery(page);
      const { user } = await renderSignUp({ environment: emailThenPhone() }, props);
      await user.type(await screen.findByRole('textbox', { name: 'Email address' }), EMAIL);
      await user.type(screen.getByRole('textbox', { name: 'Phone number' }), '5555550123');
      await user.type(passwordField(), PASSWORD);
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      await codeSent();
      const entries = window.history.length;

      await enterCode(user);
      expect(await screen.findByRole('heading', { name: 'Verify your phone' })).toBeInTheDocument();
      expect(window.history.length).toBe(entries);

      act(() => window.history.back());

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    },
  );
});

describe('going back from the backup codes, in path routing', () => {
  it('keeps the backup codes and their route, until Continue', async () => {
    visitWithQuery('/sign-up');
    const { user, navigate } = await renderSignUp(
      { environment: mfaSignUpEnvironment(), signUp: { sessionTasks: [{ key: 'setup-mfa' }] } },
      { routing: 'path', path: '/sign-up', fallbackRedirectUrl: '/welcome' },
    );
    await submitStart(user);
    await enterCode(user);
    await setupMfaHeading();
    await setUpAuthenticator(user);
    await waitFor(() => expect(window.location.pathname).toBe('/sign-up/tasks/setup-mfa'));

    const wentBack = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    act(() => window.history.back());
    await act(() => wentBack);

    await waitFor(() => expect(window.location.pathname).toBe('/sign-up/tasks/setup-mfa'));
    expect(screen.getByRole('heading', { name: AUTHENTICATOR_ENABLED })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
  });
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

describe('opening the continue route for a sign-up that needs fields and an email code, in path routing', () => {
  it('stays on continue, as legacy does', async () => {
    visitWithQuery('/sign-up/continue');
    const sawVerify = watchForHeading('Verify your email');
    const { clerk } = await renderSignUp(
      {
        environment: environment({ attributes: { username: { enabled: true, required: true } } }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }) },
      },
      { routing: 'path', path: '/sign-up' },
    );

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Username' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-up/continue');
    expect(sawVerify()).toBe(false);
    expect(await legacyNextStepRoute(clerk.client!.signUp)).toBe('continue');
  });
});

describe('opening a route from the hash, as legacy SignIn and Clerk URL builders send it, in path routing', () => {
  it('shows that route and moves the hash params into the query', async () => {
    visitWithQuery('/sign-up#/continue?redirect_url=%2Fdashboard');
    await renderSignUp(
      {
        environment: environment({ attributes: { username: { enabled: true, required: true } } }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }) },
      },
      { routing: 'path', path: '/sign-up' },
    );

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(
      '/sign-up/continue?redirect_url=%2Fdashboard',
    );
  });
});

describe('prefilling the form from the URL', () => {
  const QUERY_EMAIL = encodeURIComponent(OTHER_EMAIL);

  it.each(MODES)('prefills the email from the query, in $routing routing', async ({ page, props }) => {
    visitWithQuery(`${page}?email_address=${QUERY_EMAIL}`);
    await renderSignUp({}, props);

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(emailField()).toHaveValue(OTHER_EMAIL);
  });

  it('takes a value from the query over the same value from initialValues, and keeps the rest of initialValues', async () => {
    visitWithQuery(`/sign-up?email_address=${QUERY_EMAIL}`);
    await renderSignUp(
      { environment: environment({ attributes: { username: { enabled: true, required: true } } }) },
      { routing: 'path', path: '/sign-up', initialValues: { emailAddress: EMAIL, username: 'alice' } },
    );

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(emailField()).toHaveValue(OTHER_EMAIL);
    expect(screen.getByRole('textbox', { name: 'Username' })).toHaveValue('alice');
  });

  it('sends a value the page opened with for a field it does not show, after the host drops the query', async () => {
    visitWithQuery('/sign-up?first_name=Alice');
    const { fapi, user } = await renderSignUp({}, { routing: 'path', path: '/sign-up' });
    await screen.findByRole('heading', { name: 'Create your account' });

    act(() => window.history.replaceState(null, '', '/sign-up'));
    expect(screen.queryByRole('textbox', { name: 'First name' })).toBeNull();
    await submitStart(user);
    await codeSent();

    expect(fapi.signUp.creations[0].get('first_name')).toBe('Alice');
  });

  it.todo('prefills the email from the hash, as Clerk URL builders send it, in path routing');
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

describe('changing the routing of a mounted sign-up', () => {
  it('starts over in the new mode, as the profiles do', async () => {
    visitWithQuery('/app');
    const { user, rerender } = await renderSignUp();
    await screen.findByRole('heading', { name: 'Create your account' });

    rerender(
      <SignUp
        routing='path'
        path='/app'
      />,
    );
    await submitStart(user);
    await codeSent();

    expect(window.location.pathname).toBe('/app/verify-email-address');
  });
});

describe('under a host router that reports the pathname after sign-up writes it', () => {
  it('keeps the start form pending until the host router shows the code screen', async () => {
    visitWithQuery('/sign-up');
    const host = lateHostRouter();
    serveFapi({ environment: environment() });
    await renderWithClerk(
      <MosaicProvider routing={{ adapter: host.adapter }}>
        <SignUp
          routing='path'
          path='/sign-up'
        />
      </MosaicProvider>,
    );
    await submitStart(userEvent.setup());
    await waitFor(() => expect(window.location.pathname).toBe('/sign-up/verify-email-address'));

    await waitFor(() => expect(continueButton()).toHaveAttribute('aria-busy', 'true'));
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();

    await host.catchUp();

    expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
  });
});
