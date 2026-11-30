import type { SignUpVerificationJSON } from '@clerk/shared/types';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { holdRequests } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiSession, fapiSignUp, fapiUser, fapiVerification } from '../../../__tests__/feature/fapi';
import { SignUp } from '../sign-up';
import {
  EMAIL,
  emailField,
  environment,
  passwordField,
  renderSignUp,
  renderSignUpWithRouteProbe,
  signedInSession,
  submitStart,
  visitWithQuery,
  watchForHeading,
} from './sign-up.fixtures';

const POLL = '/v1/client/sign_ups/:id';
const SEND = '/v1/client/sign_ups/:id/prepare_verification';
const LINK_URL = `${window.location.origin}/?__clerk_mosaic_sign_up=verify`;
const EXPIRED = 'The verification link expired. Please request a new link.';
const POLL_INTERVAL_MS = 1000;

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

const linkSent = () => screen.findByRole('button', { name: /^Resend \(\d+\)$/ });

const returnParams = () => {
  const { searchParams } = new URL(window.location.href);
  return ['__clerk_mosaic_sign_up', '__clerk_status', '__clerk_created_session'].filter(name => searchParams.has(name));
};

describe('SignUp', () => {
  describe('verifying the email by link', () => {
    it('sends one link that comes back to this page and shows where it went, on an instance that verifies email by link', async () => {
      const { fapi, user } = await renderSignUp({ environment: byLink() });

      await submitStart(user);

      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      expect(screen.getByText('Use the verification link sent to your email address')).toBeInTheDocument();
      expect(screen.getByText(EMAIL)).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Verification code' })).toBeNull();
      expect(await linkSent()).toBeDisabled();
      expect(fapi.signUp.preparations).toEqual(['email_link']);
      const redirectUrl = new URL(fapi.signUp.emailLinkRedirectUrl ?? '');
      expect(redirectUrl.origin + redirectUrl.pathname).toBe(window.location.origin + window.location.pathname);
      expect(redirectUrl.searchParams.get('__clerk_mosaic_sign_up')).toBe('verify');
    });

    it('sends a link, not a code, on an instance that verifies email by code or link', async () => {
      const { fapi, user } = await renderSignUp({ environment: byLink(['email_code', 'email_link']) });

      await submitStart(user);

      expect(await linkSent()).toBeDisabled();
      expect(screen.queryByRole('textbox', { name: 'Verification code' })).toBeNull();
      expect(fapi.signUp.preparations).toEqual(['email_link']);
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

    it('waits without sending again when it opens with a link already out, and finishes once the link is opened', async () => {
      const { fapi, user, navigate } = await renderSignUpWithRouteProbe(linkOut());
      const hold = holdRequests('get', POLL);

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));

      expect(await linkSent()).toBeDisabled();
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      expect(fapi.signUp.preparations).toEqual([]);

      fapi.signUp.openEmailLink('client_other');
      hold.release();

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.client.sessions).toHaveLength(1);
      expect(fapi.signUp.preparations).toEqual([]);
    });

    it('signs in and leaves for the after sign-up URL when the link is opened in another browser', async () => {
      const { fapi, user, navigate, clerk } = await renderSignUp(
        { environment: byLink() },
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );
      const hold = holdRequests('get', POLL);

      await submitStart(user);
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      fapi.signUp.openEmailLink('client_other');
      hold.release();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      expect(fapi.client.sessions).toHaveLength(1);
      expect(clerk.session?.id).toBe(fapi.client.sessions[0].id);
    });

    it('asks for what is still missing when the link is opened in another browser before the sign-up is complete', async () => {
      const { fapi, user, navigate } = await renderSignUpWithRouteProbe(linkOut(false));
      const hold = holdRequests('get', POLL);

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      fapi.signUp.openEmailLink('client_other');
      hold.release();

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('tells the user to go to the other tab when the link is opened in this browser, and signs nobody in here', async () => {
      const { fapi, user, navigate, clerk } = await renderSignUp({ environment: byLink() });
      const hold = holdRequests('get', POLL);

      await submitStart(user);
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      fapi.signUp.openEmailLink();
      hold.release();

      expect(await screen.findByRole('heading', { name: 'Successfully verified email' })).toBeInTheDocument();
      expect(screen.getByText('Return to previous tab to continue')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Resend/ })).toBeNull();
      expect(fapi.client.sessions).toHaveLength(1);
      expect(clerk.session).toBeNull();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('says the link expired without sending another, then sends a new one on Resend', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        const { fapi, user } = await renderSignUp({ environment: byLink() });
        const hold = holdRequests('get', POLL);

        await submitStart(user);
        await waitFor(() => expect(hold.requests).toHaveLength(1));
        fapi.signUp.expireEmailLink();
        hold.release();

        await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(EXPIRED));
        expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
        expect(fapi.signUp.preparations).toEqual(['email_link']);

        vi.setSystemTime(Date.now() + 61_000);
        await user.click(await screen.findByRole('button', { name: 'Resend' }));

        expect(await linkSent()).toBeDisabled();
        expect(screen.getByRole('alert')).not.toHaveTextContent(EXPIRED);
        expect(fapi.signUp.preparations).toEqual(['email_link', 'email_link']);
        await waitFor(() => expect(hold.requests).toHaveLength(2));
      } finally {
        vi.useRealTimers();
      }
    });

    it('returns to the form with the address kept and the password cleared on Edit, and no longer follows the link', async () => {
      const { fapi, user, navigate, clerk } = await renderSignUp({ environment: byLink() });
      const hold = holdRequests('get', POLL);

      await submitStart(user);
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      await user.click(screen.getByRole('button', { name: 'Edit email address' }));

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(emailField()).toHaveValue(EMAIL);
      expect(passwordField()).toHaveValue('');

      fapi.signUp.openEmailLink('client_other');
      hold.release();
      await waitFor(() => expect(clerk.client?.sessions).toHaveLength(1));

      expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
      expect(hold.requests).toHaveLength(1);
    });
  });

  describe('leaving the link screen', () => {
    it('stops asking whether the link was opened once the user leaves the screen', async () => {
      const { fapi, user } = await renderSignUp({ environment: byLink() });

      await submitStart(user);
      await waitFor(() => expect(fapi.signUp.reloads).toBe(1));
      await user.click(screen.getByRole('button', { name: 'Edit email address' }));
      await screen.findByRole('heading', { name: 'Create your account' });
      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS / 2));
      const askedBeforeLeaving = fapi.signUp.reloads;
      await new Promise(resolve => setTimeout(resolve, 1.5 * POLL_INTERVAL_MS));

      expect(fapi.signUp.reloads).toBe(askedBeforeLeaving);
    });
  });

  describe('opening the email link', () => {
    const newSession = fapiSession({ id: 'sess_new', user: fapiUser({ id: 'user_new' }) });

    function openLink(status: string | undefined, createdSession?: string) {
      const query = new URLSearchParams({ __clerk_mosaic_sign_up: 'verify', redirect_url: '/after' });
      if (status) {
        query.set('__clerk_status', status);
      }
      if (createdSession) {
        query.set('__clerk_created_session', createdSession);
      }
      visitWithQuery(`?${query.toString()}`);
    }

    it('activates the session the link created in this browser, leaves once, and forgets the link', async () => {
      openLink('verified', newSession.id);
      const { navigate, clerk, rerender } = await renderSignUp({
        environment: byLink(),
        client: fapiClient([signedInSession, newSession]),
      });

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/after')));
      rerender(<SignUp />);

      expect(clerk.session?.id).toBe(newSession.id);
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(returnParams()).toEqual([]);
      expect(new URL(window.location.href).searchParams.get('redirect_url')).toBe('/after');
    });

    it('leaves once for a visitor the link signed in, in single-session mode', async () => {
      openLink('verified', newSession.id);
      const sawForm = watchForHeading('Create your account');
      const { navigate, clerk, rerender } = await renderSignUp({
        environment: environment({ auth_config: { single_session_mode: true } }),
        client: fapiClient([newSession]),
      });

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/after')));
      rerender(<SignUp />);

      expect(clerk.session?.id).toBe(newSession.id);
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(sawForm()).toBe(false);
    });

    it('says the sign-up is done and points back to the original tab when the session belongs to another browser', async () => {
      openLink('verified', 'sess_elsewhere');
      const { navigate } = await renderSignUp({ environment: byLink() });

      expect(await screen.findByRole('heading', { name: 'Successfully signed up' })).toBeInTheDocument();
      expect(screen.getByText('Return to original tab to continue')).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
      expect(returnParams()).toEqual([]);
    });

    it('asks for what is still missing when the link verified the email but created no session', async () => {
      openLink('verified');
      const { navigate } = await renderSignUp({
        environment: byLink(),
        client: {
          ...fapiClient(),
          sign_up: signUpWithLink({ status: 'verified', next_action: '', verified_at_client: 'client_1' }, false),
        },
      });

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
      expect(returnParams()).toEqual([]);
    });

    it('points back to the other tab when the link verified the email and this browser holds no sign-up', async () => {
      openLink('verified');
      await renderSignUp({ environment: byLink() });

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
      const { fapi, rerender } = await renderSignUp({ environment: byLink() });

      expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
      expect(screen.getByText('You may close this tab')).toBeInTheDocument();
      expect(returnParams()).toEqual([]);

      rerender(<SignUp />);

      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
      expect(fapi.signUp.creations).toHaveLength(0);
    });

    it('shows what happened to the link to a visitor who is signed in, without leaving', async () => {
      openLink('expired');
      const { navigate } = await renderSignUp({
        environment: environment({ auth_config: { single_session_mode: true } }),
        client: fapiClient([signedInSession]),
      });

      expect(await screen.findByRole('heading', { name: 'This verification link has expired' })).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
    });
  });
});
