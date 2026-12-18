import type { SignUpVerificationJSON } from '@clerk/shared/types';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { holdRequests, serveFapi, worker } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiSession, fapiSignUp, fapiUser, fapiVerification } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { SignUp } from '../sign-up';
import {
  codeSent,
  continueButton,
  EMAIL,
  emailField,
  environment,
  linkBack,
  PASSWORD,
  passwordField,
  renderSignUp,
  renderSignUpWithRouteProbe,
  signedInSession,
  submitStart,
  visitWithQuery,
  watchForHeading,
} from './sign-up.fixtures';

const CHECK = '/v1/client/sign_ups/:id';
const CHECK_PATH = /^\/v1\/client\/sign_ups\/([^/]+)$/;
const SEND = '/v1/client/sign_ups/:id/prepare_verification';
const LINK_URL = `${window.location.origin}/sign-up/verify`;
const PATH_ROUTING = { routing: 'path', path: '/sign-up' } as const;
const EXPIRED = 'The verification link expired. Please request a new link.';
const RESEND_COOLDOWN_MS = 60_000;
const ACTIVATION = '/v1/client/sessions/:id/touch';
const ACTIVATION_ERROR = 'The session could not be activated.';

const byLink = (verifications = ['email_link']) =>
  environment({ attributes: { email_address: { required: true, verifications } } });

function signUpWithLink(emailAddress: Partial<SignUpVerificationJSON>, hasPassword = true) {
  const signUp = fapiSignUp({ email_address: EMAIL, has_password: hasPassword });
  return {
    ...signUp,
    verifications: {
      ...signUp.verifications!,
      email_address: {
        ...fapiVerification('email_link'),
        next_action: 'needs_attempt',
        supported_strategies: ['email_link'],
        ...emailAddress,
      },
    },
  };
}

const linkOut = (hasPassword = true) => ({
  environment: byLink(),
  client: { ...fapiClient(), sign_up: signUpWithLink({}, hasPassword) },
  signUp: { emailLinkRedirectUrl: LINK_URL },
});

const linkOutWithPhone = () => ({
  ...linkOut(),
  environment: environment({
    attributes: {
      email_address: { required: true, verifications: ['email_link'] },
      phone_number: { enabled: true, required: true, verifications: ['phone_code'], verify_at_sign_up: true },
    },
  }),
  client: { ...fapiClient(), sign_up: { ...signUpWithLink({}), phone_number: '+15555550123' } },
});

const linkSent = () => screen.findByRole('button', { name: /^Resend \(\d+\)$/ });

const settle = () => new Promise(resolve => setTimeout(resolve, 100));

const checkedSignUp = (request: Request) => CHECK_PATH.exec(new URL(request.url).pathname)?.[1];

function holdChecks() {
  const hold = holdRequests('get', CHECK);
  return { ...hold, signUps: () => hold.requests.map(checkedSignUp), abandon: () => hold.fail() };
}

const checksInFlight = new Set<string>();

function trackCheck({ request, requestId }: { request: Request; requestId: string }) {
  if (request.method === 'GET' && checkedSignUp(request)) {
    checksInFlight.add(requestId);
  }
}

function untrackCheck({ requestId }: { requestId: string }) {
  checksInFlight.delete(requestId);
}

interface DueCheck {
  timers: EventTarget;
  id: number;
}

const dueChecks: DueCheck[] = [];

function forgetDueChecks(isForgotten: (check: DueCheck) => boolean) {
  dueChecks.splice(0, dueChecks.length, ...dueChecks.filter(check => !isForgotten(check)));
}

class ControlledTimers extends EventTarget {
  postMessage({ type, id }: { type: string; id: number }) {
    if (type === 'setTimeout') {
      dueChecks.push({ timers: this, id });
    }
    if (type === 'clearTimeout') {
      forgetDueChecks(check => check.timers === this && check.id === id);
    }
  }

  terminate() {
    forgetDueChecks(check => check.timers === this);
  }
}

function runDueChecks() {
  for (const { timers, id } of dueChecks.splice(0)) {
    timers.dispatchEvent(new MessageEvent('message', { data: { id } }));
  }
}

describe('SignUp', () => {
  beforeAll(() => {
    worker.events.on('request:start', trackCheck);
    worker.events.on('request:end', untrackCheck);
  });

  afterAll(() => {
    worker.events.removeListener('request:start', trackCheck);
    worker.events.removeListener('request:end', untrackCheck);
  });

  beforeEach(() => {
    dueChecks.length = 0;
    vi.stubGlobal('Worker', ControlledTimers);
  });

  afterEach(async () => {
    await waitFor(() => expect(checksInFlight.size, 'checks in flight when the test ended').toBe(0)).finally(() =>
      checksInFlight.clear(),
    );
    expect(dueChecks, 'checks still due when the test ended').toHaveLength(0);
  });

  describe('verifying the email by link', () => {
    it('sends one link that comes back to the verify route on this page and shows where it went, on an instance that verifies email by link', async () => {
      const { fapi, user } = await renderSignUp({ environment: byLink() });
      const checks = holdChecks();

      await submitStart(user);

      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      expect(screen.getByText('Use the verification link sent to your email address')).toBeInTheDocument();
      expect(screen.getByText(EMAIL)).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Verification code' })).toBeNull();
      expect(await linkSent()).toBeDisabled();
      expect(fapi.signUp.preparations).toEqual(['email_link']);
      expect(fapi.signUp.emailLinkRedirectUrl).toBe(linkBack('verify'));
      await waitFor(() => expect(checks.requests).toHaveLength(1));
      checks.abandon();
    });

    it('sends a link, not a code, on an instance that verifies email by code or link', async () => {
      const { fapi, user } = await renderSignUp({ environment: byLink(['email_code', 'email_link']) });
      const checks = holdChecks();

      await submitStart(user);

      expect(await linkSent()).toBeDisabled();
      expect(screen.queryByRole('textbox', { name: 'Verification code' })).toBeNull();
      expect(fapi.signUp.preparations).toEqual(['email_link']);
      await waitFor(() => expect(checks.requests).toHaveLength(1));
      checks.abandon();
    });

    it('keeps Edit disabled until the link is sent, and shows why when it could not be sent', async () => {
      const { user } = await renderSignUp({ environment: byLink() });
      const hold = holdRequests('post', SEND);

      await submitStart(user);
      await waitFor(() => expect(hold.requests).toHaveLength(1));

      expect(await screen.findByRole('button', { name: 'Edit email address' })).toBeDisabled();

      hold.fail('form_param_invalid', 'The email link could not be sent.');

      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The email link could not be sent.'));
      expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Edit email address' })).toBeEnabled();
    });

    it('sends a new link when it opens with a link already out, and finishes once the link is opened', async () => {
      const { fapi, user, navigate } = await renderSignUpWithRouteProbe(linkOut());
      const checks = holdChecks();

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));

      expect(await linkSent()).toBeDisabled();
      await waitFor(() => expect(checks.requests).toHaveLength(1));
      expect(fapi.signUp.preparations).toEqual(['email_link']);

      fapi.signUp.openEmailLink('client_other');
      checks.release();

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.client.sessions).toHaveLength(1);
      expect(fapi.signUp.preparations).toEqual(['email_link']);
    });

    it('shows why when FAPI refuses to send another link, and offers Resend once the cooldown ends', async () => {
      const { user } = await renderSignUpWithRouteProbe(linkOut());
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const send = holdRequests('post', SEND);

        await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
        await waitFor(() => expect(send.requests).toHaveLength(1));
        send.fail('too_many_requests', 'Too many requests. Please try again later.');

        await waitFor(() =>
          expect(screen.getByRole('alert')).toHaveTextContent('Too many requests. Please try again later.'),
        );
        expect(await linkSent()).toBeDisabled();
        await act(() => vi.advanceTimersByTimeAsync(RESEND_COOLDOWN_MS));
        expect(screen.getByRole('button', { name: 'Resend' })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Edit email address' })).toBeEnabled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('keeps asking until the link is opened in another browser, then signs in and leaves for the after sign-up URL', async () => {
      const { fapi, user, navigate, clerk } = await renderSignUp(
        { environment: byLink() },
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );
      const checks = holdChecks();

      await submitStart(user);
      await waitFor(() => expect(checks.requests).toHaveLength(1));
      checks.release();
      await waitFor(() => expect(dueChecks).toHaveLength(1));
      expect(navigate).not.toHaveBeenCalled();

      fapi.signUp.openEmailLink('client_other');
      runDueChecks();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      expect(checks.requests).toHaveLength(2);
      expect(fapi.client.sessions).toHaveLength(1);
      expect(clerk.session?.id).toBe(fapi.client.sessions[0].id);
    });

    it('asks for what is still missing when the link is opened in another browser before the sign-up is complete', async () => {
      const { fapi, user, navigate } = await renderSignUpWithRouteProbe(linkOut(false));
      const checks = holdChecks();

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
      await waitFor(() => expect(checks.requests).toHaveLength(1));
      fapi.signUp.openEmailLink('client_other');
      checks.release();

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('moves on to the phone and sends one code when the link is opened in another browser with the phone still to verify', async () => {
      const { fapi, user } = await renderSignUpWithRouteProbe(linkOutWithPhone());
      const checks = holdChecks();

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
      await waitFor(() => expect(checks.requests).toHaveLength(1));
      fapi.signUp.openEmailLink('client_other');
      checks.release();

      expect(await screen.findByRole('heading', { name: 'Verify your phone' })).toBeInTheDocument();
      expect(await codeSent()).toBeDisabled();
      await settle();
      expect(fapi.signUp.preparations).toEqual(['email_link', 'phone_code:sms']);
    });

    it('tells the user to go to the other tab when the link is opened in this browser, and signs nobody in here', async () => {
      const { fapi, user, navigate, clerk } = await renderSignUp({ environment: byLink() });
      const checks = holdChecks();

      await submitStart(user);
      await waitFor(() => expect(checks.requests).toHaveLength(1));
      fapi.signUp.openEmailLink();
      checks.release();

      expect(await screen.findByRole('heading', { name: 'Successfully verified email' })).toBeInTheDocument();
      expect(screen.getByText('Return to previous tab to continue')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Resend/ })).toBeNull();
      expect(fapi.client.sessions).toHaveLength(1);
      expect(clerk.session).toBeNull();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('sends no phone code from the tab that waits when the link is opened in this browser with the phone still to verify', async () => {
      const { fapi, user } = await renderSignUpWithRouteProbe(linkOutWithPhone());
      const checks = holdChecks();
      const sawPhoneScreen = watchForHeading('Verify your phone');

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
      await waitFor(() => expect(checks.requests).toHaveLength(1));
      fapi.signUp.openEmailLink();
      checks.release();

      expect(await screen.findByRole('heading', { name: 'Successfully verified email' })).toBeInTheDocument();
      expect(screen.getByText('Return to previous tab to continue')).toBeInTheDocument();
      await settle();
      expect(fapi.signUp.preparations).toEqual(['email_link']);
      expect(sawPhoneScreen()).toBe(false);
    });

    it('says the link expired without sending another, then sends a new one on Resend', async () => {
      const { fapi } = await renderSignUp({ environment: byLink() });
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        const checks = holdChecks();

        await submitStart(user);
        await waitFor(() => expect(checks.requests).toHaveLength(1));
        fapi.signUp.expireEmailLink();
        checks.release();

        await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(EXPIRED));
        expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
        expect(fapi.signUp.preparations).toEqual(['email_link']);

        const checksAfterResend = holdChecks();
        await act(() => vi.advanceTimersByTimeAsync(RESEND_COOLDOWN_MS));
        await user.click(screen.getByRole('button', { name: 'Resend' }));

        expect(await linkSent()).toBeDisabled();
        expect(screen.getByRole('alert')).not.toHaveTextContent(EXPIRED);
        expect(fapi.signUp.preparations).toEqual(['email_link', 'email_link']);
        await waitFor(() => expect(checksAfterResend.requests).toHaveLength(1));
        checksAfterResend.abandon();
      } finally {
        vi.useRealTimers();
      }
    });

    it('shows why and keeps Edit and Resend usable when the session cannot be activated after the link is opened', async () => {
      const { fapi, navigate } = await renderSignUp({ environment: byLink() });
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        const checks = holdChecks();
        await submitStart(user);
        await waitFor(() => expect(checks.requests).toHaveLength(1));
        const activation = holdRequests('post', ACTIVATION);
        fapi.signUp.openEmailLink('client_other');
        checks.release();
        await waitFor(() => expect(activation.requests).toHaveLength(1));

        activation.fail('form_param_invalid', ACTIVATION_ERROR);

        await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ACTIVATION_ERROR));
        await act(() => vi.advanceTimersByTimeAsync(RESEND_COOLDOWN_MS));
        expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Edit email address' })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Resend' })).toBeEnabled();
        expect(navigate).not.toHaveBeenCalled();

        const resend = holdRequests('post', SEND);
        await user.click(screen.getByRole('button', { name: 'Resend' }));
        await waitFor(() => expect(resend.requests).toHaveLength(1));
        resend.release();
        expect(await linkSent()).toBeDisabled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('returns to the form with the address kept and the password cleared on Edit, and no longer follows the link', async () => {
      const { fapi, user, navigate, clerk } = await renderSignUp({ environment: byLink() });
      const checks = holdChecks();

      await submitStart(user);
      await waitFor(() => expect(checks.requests).toHaveLength(1));
      await user.click(screen.getByRole('button', { name: 'Edit email address' }));

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(emailField()).toHaveValue(EMAIL);
      expect(passwordField()).toHaveValue('');

      fapi.signUp.openEmailLink('client_other');
      checks.release();
      await waitFor(() => expect(clerk.client?.sessions).toHaveLength(1));

      expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
      expect(checks.requests).toHaveLength(1);
    });
  });

  describe('leaving the link screen', () => {
    it('asks only about the new sign-up after the user edits and continues, although a check on the old one was due', async () => {
      const { user } = await renderSignUp({ environment: byLink() });
      const checks = holdChecks();

      await submitStart(user);
      await waitFor(() => expect(checks.requests).toHaveLength(1));
      checks.release();
      await waitFor(() => expect(dueChecks).toHaveLength(1));

      const checksAfterLeaving = holdChecks();
      await user.click(screen.getByRole('button', { name: 'Edit email address' }));
      await screen.findByRole('heading', { name: 'Create your account' });
      runDueChecks();
      await user.type(passwordField(), PASSWORD);
      await user.click(continueButton());

      await waitFor(() => expect(checksAfterLeaving.signUps()).toContain('sua_2'));
      expect(checksAfterLeaving.signUps()).toEqual(['sua_2']);
      expect(checks.signUps()).toEqual(['sua_1']);
      checksAfterLeaving.abandon();
    });
  });

  describe('going back after the link was opened in another browser', () => {
    it.each([{ routing: 'path', page: '/sign-up', props: PATH_ROUTING }] as const)(
      'shows the form, not a link screen that sends another link, in $routing routing',
      async ({ page, props }) => {
        visitWithQuery(page);
        const { fapi, user } = await renderSignUp({ environment: linkOutWithPhone().environment }, props);
        const checks = holdChecks();
        await user.type(await screen.findByRole('textbox', { name: 'Email address' }), EMAIL);
        await user.type(screen.getByRole('textbox', { name: 'Phone number' }), '5555550123');
        await user.type(passwordField(), PASSWORD);
        await user.click(continueButton());
        await waitFor(() => expect(checks.requests).toHaveLength(1));
        const entries = window.history.length;

        fapi.signUp.openEmailLink('client_other');
        checks.release();
        expect(await screen.findByRole('heading', { name: 'Verify your phone' })).toBeInTheDocument();
        await codeSent();
        expect(window.history.length).toBe(entries);

        act(() => window.history.back());

        expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
        await settle();
        expect(fapi.signUp.preparations).toEqual(['email_link', 'phone_code:sms']);
      },
    );
  });

  describe('opening the email link', () => {
    const newSession = fapiSession({ id: 'sess_new', user: fapiUser({ id: 'user_new' }) });

    function openLink(status: string | undefined, createdSession?: string) {
      const query = new URLSearchParams({ redirect_url: '/after' });
      if (status) {
        query.set('__clerk_status', status);
      }
      if (createdSession) {
        query.set('__clerk_created_session', createdSession);
      }
      visitWithQuery(`/sign-up/verify?${query.toString()}`);
    }

    it('signs in from a link sent after a rejected invitation, although the invitation page carried its own status', async () => {
      visitWithQuery('/sign-up?__clerk_ticket=tkt_unknown&__clerk_status=sign_up');
      const { fapi, user, unmount } = await renderSignUp({ environment: byLink() }, PATH_ROUTING);
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/no longer valid/));
      const checks = holdChecks();
      await submitStart(user);
      await waitFor(() => expect(checks.requests).toHaveLength(1));
      unmount();
      checks.abandon();

      const landing = new URL(fapi.signUp.openEmailLink());
      expect(landing.pathname).toBe('/sign-up/verify');
      window.history.replaceState(null, '', `${landing.pathname}${landing.search}`);
      const sawInvalid = watchForHeading('This verification link is invalid');
      const { navigate, clerk } = await renderWithClerk(<SignUp {...PATH_ROUTING} />, {
        signUpFallbackRedirectUrl: '/welcome',
      });

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      expect(clerk.session?.id).toBe(fapi.client.sessions[0].id);
      expect(sawInvalid()).toBe(false);
    });

    it('activates the session the link created in this browser and leaves once', async () => {
      openLink('verified', newSession.id);
      const { navigate, clerk, rerender } = await renderSignUp(
        {
          environment: byLink(),
          client: fapiClient([signedInSession, newSession]),
        },
        PATH_ROUTING,
      );

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/after')));
      rerender(<SignUp {...PATH_ROUTING} />);

      expect(clerk.session?.id).toBe(newSession.id);
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(new URL(window.location.href).searchParams.get('redirect_url')).toBe('/after');
    });

    it('keeps the organization task up, pending, while its action runs after the link created the session', async () => {
      openLink('verified', newSession.id);
      const { user } = await renderSignUp(
        {
          environment: byLink(),
          client: fapiClient([
            signedInSession,
            { ...newSession, status: 'pending', tasks: [{ key: 'choose-organization' }] },
          ]),
        },
        PATH_ROUTING,
      );
      await screen.findByRole('heading', { name: 'Create organization' });
      const signOut = holdRequests('post', '/v1/client/sessions/:id/remove');

      await user.click(screen.getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(signOut.requests).toHaveLength(1));

      expect(screen.getByRole('heading', { name: 'Create organization' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
      signOut.release();
    });

    it('activates the session the link created when a virtual sign-up mounts after Clerk has loaded', async () => {
      visitWithQuery(
        `/app?redirect_url=%2Fafter&__clerk_status=verified&__clerk_created_session=${newSession.id}&l.sign-up=verify`,
      );
      serveFapi({ environment: byLink(), client: fapiClient([signedInSession, newSession]) });
      const { navigate, clerk, rerender } = await renderWithClerk(<div />);
      rerender(<SignUp />);

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/after')));
      expect(clerk.session?.id).toBe(newSession.id);
    });

    it('opens the link without a React error in the console', async () => {
      const errors = vi.spyOn(console, 'error');
      openLink('verified', newSession.id);
      const { navigate } = await renderSignUp(
        { environment: byLink(), client: fapiClient([signedInSession, newSession]) },
        PATH_ROUTING,
      );

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/after')));
      expect(errors.mock.calls.flat().join(' ')).not.toContain('flushSync');
      errors.mockRestore();
    });

    it('leaves once for a visitor the link signed in, in single-session mode', async () => {
      openLink('verified', newSession.id);
      const sawForm = watchForHeading('Create your account');
      const { navigate, clerk, rerender } = await renderSignUp(
        {
          environment: environment({ auth_config: { single_session_mode: true } }),
          client: fapiClient([newSession]),
        },
        PATH_ROUTING,
      );

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/after')));
      rerender(<SignUp {...PATH_ROUTING} />);

      expect(clerk.session?.id).toBe(newSession.id);
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(sawForm()).toBe(false);
    });

    it.each([
      ['single-session', true],
      ['multi-session', false],
    ])(
      'shows the link as failed when the session it created cannot be activated, in %s mode',
      async (_, singleSession) => {
        openLink('verified', newSession.id);
        serveFapi({
          environment: environment({ auth_config: { single_session_mode: singleSession } }),
          client: fapiClient([newSession]),
        });
        const activation = holdRequests('post', ACTIVATION);
        const { navigate } = await renderWithClerk(<SignUp {...PATH_ROUTING} />);
        await waitFor(() => expect(activation.requests).toHaveLength(1));

        activation.fail('form_param_invalid', ACTIVATION_ERROR);

        expect(await screen.findByRole('heading', { name: 'This verification link is invalid' })).toBeInTheDocument();
        expect(screen.getByText('Return to the original tab to continue.')).toBeInTheDocument();
        expect(screen.queryByText(ACTIVATION_ERROR)).toBeNull();
        expect(navigate).not.toHaveBeenCalled();
      },
    );

    it('says the sign-up is done and points back to the original tab when the session belongs to another browser', async () => {
      openLink('verified', 'sess_elsewhere');
      const { navigate } = await renderSignUp({ environment: byLink() }, PATH_ROUTING);

      expect(await screen.findByRole('heading', { name: 'Successfully signed up' })).toBeInTheDocument();
      expect(screen.getByText('Return to original tab to continue')).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('asks for what is still missing when the link verified the email but created no session', async () => {
      openLink('verified');
      const { navigate } = await renderSignUp(
        {
          environment: byLink(),
          client: {
            ...fapiClient(),
            sign_up: signUpWithLink({ status: 'verified', next_action: '', verified_at_client: 'client_1' }, false),
          },
        },
        PATH_ROUTING,
      );

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('points back to the other tab when the link verified the email and this browser holds no sign-up', async () => {
      openLink('verified');
      await renderSignUp({ environment: byLink() }, PATH_ROUTING);

      expect(await screen.findByRole('heading', { name: 'Successfully verified email' })).toBeInTheDocument();
      expect(screen.getByText('Return to previous tab to continue')).toBeInTheDocument();
    });

    it.each([
      ['expired', 'This verification link has expired'],
      ['client_mismatch', 'Verification link is invalid for this device'],
      ['transferable', 'Email verified'],
      ['failed', 'This verification link is invalid'],
      ['bogus', 'This verification link is invalid'],
      [undefined, 'This verification link is invalid'],
    ])('shows what happened to a link that comes back %s', async (status, title) => {
      openLink(status);
      const { fapi, rerender } = await renderSignUp({ environment: byLink() }, PATH_ROUTING);

      expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
      expect(screen.getByText('You may close this tab')).toBeInTheDocument();

      rerender(<SignUp {...PATH_ROUTING} />);

      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
      expect(fapi.signUp.creations).toHaveLength(0);
    });

    it('keeps showing an expired link, without starting enterprise SSO, when this browser holds a sign-up that needs it', async () => {
      openLink('expired');
      const { clerk, fapi } = await renderSignUp(
        {
          environment: byLink(),
          client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }) },
          signUp: {
            enterpriseDomains: ['example.com'],
            oauth: { enterprise_sso: { emailAddress: EMAIL } },
          },
        },
        PATH_ROUTING,
      );
      const leave = vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});
      await waitFor(() => expect(window.location.pathname).toBe('/sign-up/enterprise-connections'));
      await settle();

      expect(screen.getByRole('heading', { name: 'This verification link has expired' })).toBeInTheDocument();
      expect([...fapi.signUp.creations, ...fapi.signUp.updates]).toHaveLength(0);
      expect(leave).not.toHaveBeenCalled();
    });

    it('activates and leaves again, not a failed link, when the user comes back to the page the link opened, as ui does', async () => {
      openLink('verified', newSession.id);
      const first = await renderSignUp({ environment: byLink(), client: fapiClient([newSession]) }, PATH_ROUTING);
      await waitFor(() => expect(first.navigate).toHaveBeenCalledWith(expect.stringContaining('/after')));
      first.unmount();
      resetAuthSignals();
      const sawInvalid = watchForHeading('This verification link is invalid');

      const { navigate } = await renderWithClerk(<SignUp {...PATH_ROUTING} />);

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/after')));
      expect(sawInvalid()).toBe(false);
    });

    it('shows what happened to the link to a visitor who is signed in, without leaving', async () => {
      openLink('expired');
      const { navigate } = await renderSignUp(
        {
          environment: environment({ auth_config: { single_session_mode: true } }),
          client: fapiClient([signedInSession]),
        },
        PATH_ROUTING,
      );

      expect(await screen.findByRole('heading', { name: 'This verification link has expired' })).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
    });
  });
});
