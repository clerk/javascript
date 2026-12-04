import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { holdRequests } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiSignUp } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import type { RoutingMode } from '../../../routing/use-mosaic-location';
import { SignUp, type SignUpProps } from '../sign-up';
import {
  codeSent,
  EMAIL,
  emailField,
  enterCode,
  environment,
  legacyNextStepRoute,
  OTHER_EMAIL,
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
  { routing: 'hash', page: '/app', props: { routing: 'hash' } },
  { routing: 'query', page: '/app', props: { routing: 'query' } },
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
    { ...MODES[0], link: `/sign-up#/verify?redirect_url=${DASHBOARD}` },
    { ...MODES[1], link: `/sign-up/verify?redirect_url=${DASHBOARD}` },
    { ...MODES[2], link: `/app?redirect_url=${DASHBOARD}#.sign-up=verify` },
    { ...MODES[3], link: `/app?redirect_url=${DASHBOARD}&.sign-up=verify` },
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
      expect(window.location.search).not.toContain('__clerk_status');
      expect(window.location.search).not.toContain('__clerk_created_session');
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

describe('opening a URL Clerk built with the route in its hash, in path routing', () => {
  const props: SignUpProps = { routing: 'path', path: '/sign-up' };

  it('shows the continue screen at the continue pathname, with the params in the query', async () => {
    visitWithQuery('/sign-up#/continue?sign_up_force_redirect_url=%2Fafter');
    await renderSignUp(
      {
        environment: environment({
          attributes: { email_address: { required: false }, phone_number: { enabled: true, required: false } },
        }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ has_password: true }) },
      },
      props,
    );

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-up/continue');
    expect(new URLSearchParams(window.location.search).get('sign_up_force_redirect_url')).toBe('/after');
    expect(window.location.hash).toBe('');
  });

  it('leaves for the redirect_url from the hash after sign-up', async () => {
    visitWithQuery('/sign-up#/?redirect_url=%2Fafter');
    const { user, navigate } = await renderSignUp({}, props, { signUpFallbackRedirectUrl: '/welcome' });

    await submitStart(user);
    await enterCode(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/after'));
    expect(navigate).not.toHaveBeenCalledWith(expect.stringContaining('/welcome'));
  });
});

describe('opening a URL Clerk built with the route in its hash, in hash routing', () => {
  it('shows the continue screen with its route in the hash param and the params in the query', async () => {
    visitWithQuery('/app#/continue?sign_up_force_redirect_url=%2Fafter');
    await renderSignUp(
      {
        environment: environment({
          attributes: { email_address: { required: false }, phone_number: { enabled: true, required: false } },
        }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ has_password: true }) },
      },
      { routing: 'hash' },
    );

    expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/app');
    expect(window.location.hash).toBe('#.sign-up=continue');
    expect(new URLSearchParams(window.location.search).get('sign_up_force_redirect_url')).toBe('/after');
  });
});

describe('opening the continue route for a sign-up that needs fields and an email code, in path routing', () => {
  it.each(['/sign-up/continue', '/sign-up#/continue'])('stays on continue at %s, as legacy does', async url => {
    visitWithQuery(url);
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

describe('prefilling the form from the URL', () => {
  const QUERY_EMAIL = encodeURIComponent(OTHER_EMAIL);

  it.each(MODES)('prefills the email from the query, in $routing routing', async ({ page, props }) => {
    visitWithQuery(`${page}?email_address=${QUERY_EMAIL}`);
    await renderSignUp({}, props);

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(emailField()).toHaveValue(OTHER_EMAIL);
  });

  it.each([
    { routing: 'path', url: `/sign-up#/?email_address=${QUERY_EMAIL}`, props: { routing: 'path', path: '/sign-up' } },
    { routing: 'hash', url: `/app#/?email_address=${QUERY_EMAIL}`, props: { routing: 'hash' } },
  ] as const)(
    'prefills the email from the params Clerk put in the hash, in $routing routing',
    async ({ url, props }) => {
      visitWithQuery(url);
      await renderSignUp({}, props);

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(emailField()).toHaveValue(OTHER_EMAIL);
    },
  );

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
