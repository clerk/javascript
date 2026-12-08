import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { describe, expect, it } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { type FakeFapiSeed, holdRequests, serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiSignUp } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { MosaicProvider } from '../../../mosaic-provider';
import type { RoutingMode } from '../../../routing/use-mosaic-location';
import { SignUp, type SignUpProps } from '../sign-up';
import {
  codeSent,
  EMAIL,
  emailField,
  enterCode,
  environment,
  PASSWORD,
  passwordField,
  renderSignUp,
  submitStart,
  visitWithQuery,
  watchFor,
  watchForHeading,
} from './sign-up.fixtures';

const ACTIVATION = '/v1/client/sessions/:id/touch';
const ACTIVATION_ERROR = 'The session could not be activated.';

const MODES: Array<{ routing: RoutingMode; page: string; props: SignUpProps }> = [
  { routing: 'virtual', page: '/app', props: {} },
  { routing: 'path', page: '/sign-up', props: { routing: 'path', path: '/sign-up' } },
  { routing: 'hash', page: '/app', props: { routing: 'hash' } },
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
    { ...MODES[2], link: `/app?redirect_url=${DASHBOARD}#.sign-up=verify` },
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

describe('opening the sign-up URL with a route Clerk put in its hash', () => {
  const AT_SIGN_UP_URL: Array<{ routing: RoutingMode; props: SignUpProps; route: (route: string) => string }> = [
    { routing: 'virtual', props: {}, route: () => '/sign-up' },
    { routing: 'path', props: { routing: 'path', path: '/sign-up' }, route: route => `/sign-up/${route}` },
    {
      routing: 'hash',
      props: { routing: 'hash' },
      route: route => `/sign-up#.sign-up=${encodeURIComponent(route)}`,
    },
  ];

  const handedOver: FakeFapiSeed = {
    environment: environment({
      attributes: { email_address: { required: false }, phone_number: { enabled: true, required: false } },
    }),
    client: { ...fapiClient(), sign_up: fapiSignUp({ has_password: true }) },
  };

  const address = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;

  it.each(AT_SIGN_UP_URL)(
    'shows the missing fields of a sign-up that SignIn handed over, and never the start screen, in $routing routing',
    async ({ props, route }) => {
      visitWithQuery('/sign-up#/continue');
      const sawStart = watchForHeading('Create your account');
      await renderSignUp(handedOver, props);

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(sawStart()).toBe(false);
      expect(address()).toBe(route('continue'));
    },
  );

  it.each(AT_SIGN_UP_URL)(
    'never shows the start screen when sign-up mounts after Clerk has loaded, in $routing routing',
    async ({ props, route }) => {
      visitWithQuery('/sign-up#/continue');
      serveFapi(handedOver);
      const view = await renderWithClerk(<div />);
      expect(address()).toBe('/sign-up#/continue');

      const sawStart = watchForHeading('Create your account');
      view.rerender(
        <StrictMode>
          <SignUp {...props} />
        </StrictMode>,
      );

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(sawStart()).toBe(false);
      expect(address()).toBe(route('continue'));
    },
  );

  it.each(AT_SIGN_UP_URL)(
    'shows the missing fields in the commit that mounts sign-up with its provider, with no fallback before them, in $routing routing',
    async ({ props, route }) => {
      visitWithQuery('/sign-in');
      serveFapi(handedOver);
      const view = await renderWithClerk(<div />);
      const sawFallback = watchFor(() => screen.queryByText('Loading sign-up') !== null);
      const sawStart = watchForHeading('Create your account');

      window.history.replaceState(null, '', '/sign-up#/continue?first_name=Ada');
      view.rerender(
        <MosaicProvider>
          <SignUp
            {...props}
            fallback={<p>Loading sign-up</p>}
          />
        </MosaicProvider>,
      );

      expect(screen.getByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      const { pathname, hash } = new URL(route('continue'), window.location.origin);
      await waitFor(() => expect(address()).toBe(`${pathname}?first_name=Ada${hash}`));
      expect(screen.getByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(sawFallback()).toBe(false);
      expect(sawStart()).toBe(false);
    },
  );

  it.each(AT_SIGN_UP_URL)(
    'shows the missing fields in the commit that mounts sign-up, with no fallback and never the start screen, when SignIn hands over with a client-side navigation, in $routing routing',
    async ({ props, route }) => {
      visitWithQuery('/sign-in');
      serveFapi(handedOver);
      const view = await renderWithClerk(<div />);
      const sawFallback = watchFor(() => screen.queryByText('Loading sign-up') !== null);
      const sawStart = watchForHeading('Create your account');

      window.history.pushState(null, '', '/sign-up#/continue?first_name=Ada');
      view.rerender(
        <SignUp
          {...props}
          fallback={<p>Loading sign-up</p>}
        />,
      );

      expect(screen.getByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      const { pathname, hash } = new URL(route('continue'), window.location.origin);
      await waitFor(() => expect(address()).toBe(`${pathname}?first_name=Ada${hash}`));
      expect(screen.getByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(sawFallback()).toBe(false);
      expect(sawStart()).toBe(false);
    },
  );

  it.each(AT_SIGN_UP_URL)(
    'leaves a complete sign-up for the redirect URL in the fragment a client-side navigation brought, though the params are not in the query yet, in $routing routing',
    async ({ props }) => {
      visitWithQuery('/sign-up');
      const { user, navigate, rerender } = await renderSignUp({}, props, { signUpFallbackRedirectUrl: '/welcome' });
      const failed = holdRequests('post', ACTIVATION);
      await submitStart(user);
      await enterCode(user);
      await waitFor(() => expect(failed.requests).toHaveLength(1));
      failed.fail('form_param_invalid', ACTIVATION_ERROR);
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ACTIVATION_ERROR));

      rerender(<span />);
      window.history.pushState(null, '', '/sign-up#/continue?redirect_url=%2Fafter');
      rerender(<SignUp {...props} />);

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(navigate.mock.calls.map(([to]) => to)).toEqual([expect.stringContaining('/after')]);
    },
  );

  it.each(AT_SIGN_UP_URL)(
    'shows the code screen for the nested verify route, in $routing routing',
    async ({ props, route }) => {
      visitWithQuery('/sign-up');
      const { user, unmount } = await renderSignUp({}, props);
      await submitStart(user);
      await codeSent();
      unmount();
      resetAuthSignals();

      window.history.replaceState(null, '', '/sign-up#/continue/verify-email-address');
      await renderWithClerk(<SignUp {...props} />);

      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      await waitFor(() => expect(address()).toBe(route('continue/verify-email-address')));
    },
  );

  it.each(AT_SIGN_UP_URL)(
    'leaves for the redirect URL in the link buildSignUpUrl() makes, over one in the query, in $routing routing',
    async ({ props }) => {
      visitWithQuery('/sign-up');
      serveFapi({ environment: environment() });
      const view = await renderWithClerk(<div />, { signUpFallbackRedirectUrl: '/welcome' });
      const link = new URL(view.clerk.buildSignUpUrl({ redirectUrl: '/after' }), window.location.origin);
      expect(`${link.pathname}${link.hash.slice(0, 2)}`).toBe('/sign-up#/');
      window.history.replaceState(null, '', `/sign-up?redirect_url=%2Fbefore${link.hash}`);

      view.rerender(<SignUp {...props} />);
      const user = userEvent.setup();
      await submitStart(user);
      await enterCode(user);

      await waitFor(() => expect(view.navigate).toHaveBeenCalledWith('/after'));
      expect(view.navigate).not.toHaveBeenCalledWith(expect.stringMatching(/\/welcome|\/before/));
    },
  );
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

    rerender(<SignUp routing='hash' />);
    await submitStart(user);
    await codeSent();

    expect(window.location.hash).toBe('#.sign-up=verify-email-address');
  });
});
