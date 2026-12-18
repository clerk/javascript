import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { tick } from '../../../__tests__/async';
import { holdRequests, serveFapi, VERIFICATION_CODE } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiSignUp,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import {
  AUTHENTICATOR_ENABLED,
  holdNavigation,
  setUpAuthenticator,
  setupMfaHeading,
} from '../../sign-in/__tests__/sign-in.fixtures';
import { SignUp } from '../sign-up';
import {
  codeSent,
  continueButton,
  EMAIL,
  emailField,
  enterCode,
  environment,
  mfaSignUpEnvironment,
  minimumPasswordLength,
  OTHER_EMAIL,
  PASSWORD,
  passwordField,
  renderSignUp,
  renderSignUpWithRouteProbe,
  SHORT_PASSWORD,
  signedInSession,
  submitStart,
  visitWithQuery,
  watchFor,
  watchForHeading,
} from './sign-up.fixtures';

function captureNavigations() {
  const navigation = (window as unknown as { navigation: EventTarget }).navigation;
  const urls: string[] = [];
  const onNavigate = (event: Event) => {
    urls.push((event as Event & { destination: { url: string } }).destination.url);
    event.preventDefault();
  };
  navigation.addEventListener('navigate', onNavigate);
  onTestFinished(() => navigation.removeEventListener('navigate', onNavigate));
  return urls;
}

describe('SignUp', () => {
  describe('signing up with an email and password', () => {
    it('creates the sign-up, verifies the email and leaves for the after sign-up URL', async () => {
      const { fapi, user, navigate, clerk } = await renderSignUp({}, {}, { signUpFallbackRedirectUrl: '/welcome' });

      await submitStart(user);

      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      expect(screen.getByText(EMAIL)).toBeInTheDocument();
      await waitFor(() => expect(fapi.signUp.preparations).toEqual(['email_code']));

      await enterCode(user);

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      expect(fapi.client.sessions).toHaveLength(1);
      expect(clerk.session?.id).toBe(fapi.client.sessions[0].id);
      expect(fapi.signUp.preparations).toEqual(['email_code']);
    });

    it('shows only required fields until optional fields are asked for', async () => {
      const view = await renderSignUp();

      expect(await screen.findByRole('textbox', { name: 'Email address' })).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'First name' })).toBeNull();
      expect(screen.queryByRole('textbox', { name: 'Username' })).toBeNull();

      view.rerender(<SignUp showOptionalFields />);

      expect(await screen.findByRole('textbox', { name: 'First name' })).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Username' })).toBeInTheDocument();
    });

    it('sends a prefilled value for an optional field it does not show', async () => {
      const { fapi, user } = await renderSignUp({}, { initialValues: { firstName: 'Alice' } });

      await submitStart(user);
      await codeSent();

      expect(screen.queryByRole('textbox', { name: 'First name' })).toBeNull();
      expect(fapi.signUp.creations[0].get('first_name')).toBe('Alice');
    });

    it('prefills the form and sends the metadata and a trimmed username', async () => {
      const { fapi, user } = await renderSignUp(
        { environment: environment({ attributes: { username: { required: true } } }) },
        { initialValues: { emailAddress: EMAIL }, unsafeMetadata: { plan: 'pro' } },
      );

      expect(await screen.findByRole('textbox', { name: 'Email address' })).toHaveValue(EMAIL);
      await user.type(screen.getByRole('textbox', { name: 'Username' }), '  alice  ');
      await user.type(passwordField(), PASSWORD);
      await user.click(continueButton());

      await codeSent();
      const [body] = fapi.signUp.creations;
      expect(body.get('email_address')).toBe(EMAIL);
      expect(body.get('username')).toBe('alice');
      expect(body.get('unsafe_metadata')).toBe(JSON.stringify({ plan: 'pro' }));
    });

    it('locks the form while the sign-up is being created', async () => {
      const { user } = await renderSignUp();
      const hold = holdRequests('post', '/v1/client/sign_ups');

      await submitStart(user);

      await waitFor(() => expect(emailField()).toHaveAttribute('aria-disabled', 'true'));
      expect(passwordField()).toHaveAttribute('aria-disabled', 'true');

      hold.release();

      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      await codeSent();
    });

    it('shows a rejected email address on its field and stays on the form', async () => {
      const { fapi, user } = await renderSignUp({ signUp: { takenEmailAddresses: [EMAIL] } });

      await submitStart(user);

      expect(await screen.findByText('That email address is taken. Please try another.')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(fapi.signUp.preparations).toEqual([]);
    });

    it('checks the password while it is typed', async () => {
      const { user } = await renderSignUp();

      await user.type(await screen.findByLabelText('Password', { selector: 'input' }), 'abc');

      expect(await screen.findByText('Your password must contain 8 or more characters.')).toBeInTheDocument();
    });

    it.each([
      {
        screen: 'the start form',
        open: async () => {
          const view = await renderSignUp({ environment: minimumPasswordLength(12) });
          await view.user.type(await screen.findByRole('textbox', { name: 'Email address' }), EMAIL);
          return { user: view.user, sent: view.fapi.signUp.creations };
        },
      },
      {
        screen: 'the continue screen',
        open: async () => {
          const view = await renderSignUpWithRouteProbe({
            environment: minimumPasswordLength(12),
            client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL }) },
          });
          await view.user.click(screen.getByRole('button', { name: 'Open the verify route' }));
          await enterCode(view.user);
          expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
          return { user: view.user, sent: view.fapi.signUp.updates };
        },
      },
    ])('names the instance minimum when FAPI rejects a password as too short on $screen', async ({ open }) => {
      const { user, sent } = await open();

      await user.type(passwordField(), SHORT_PASSWORD);
      await user.click(continueButton());

      await waitFor(() => expect(passwordField()).toBeInvalid());
      expect(passwordField()).toHaveAccessibleDescription('Your password must contain 12 or more characters.');
      expect(sent).toHaveLength(1);
    });

    it('shows a taken email address beside the password FAPI rejected with it', async () => {
      const { user } = await renderSignUp({
        environment: minimumPasswordLength(12),
        signUp: { takenEmailAddresses: [EMAIL] },
      });

      await user.type(await screen.findByRole('textbox', { name: 'Email address' }), EMAIL);
      await user.type(passwordField(), SHORT_PASSWORD);
      await user.click(continueButton());

      await waitFor(() => expect(passwordField()).toBeInvalid());
      expect(passwordField()).toHaveAccessibleDescription('Your password must contain 12 or more characters.');
      expect(emailField()).toHaveAccessibleDescription('That email address is taken. Please try another.');
    });

    it('shows what FAPI suggests when it rejects a password as too weak', async () => {
      const { user } = await renderSignUp({ signUp: { weakPasswords: { [PASSWORD]: ['anotherWord'] } } });

      await submitStart(user);

      await waitFor(() => expect(passwordField()).toBeInvalid());
      expect(passwordField()).toHaveAccessibleDescription(
        'Your password is not strong enough. Add more words that are less common.',
      );
    });

    it('asks for legal consent and sends it', async () => {
      const { fapi, user } = await renderSignUp({
        environment: environment({
          user_settings: {
            sign_up: {
              allowlist_only: false,
              progressive: true,
              captcha_enabled: false,
              mode: 'public',
              legal_consent_enabled: true,
            },
          },
        }),
      });

      await user.type(await screen.findByRole('textbox', { name: 'Email address' }), EMAIL);
      await user.type(passwordField(), PASSWORD);
      await user.click(screen.getByRole('checkbox'));
      await user.click(continueButton());

      await waitFor(() => expect(fapi.signUp.creations).toHaveLength(1));
      expect(fapi.signUp.creations[0].get('legal_accepted')).toBe('true');
      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      await codeSent();
    });

    it('names each empty required field when Continue is pressed, and creates nothing until they are filled', async () => {
      const { fapi, user } = await renderSignUp({
        environment: environment({
          attributes: { first_name: { enabled: true, required: true }, username: { required: true } },
        }),
      });

      await submitStart(user);

      const firstName = screen.getByRole('textbox', { name: 'First name' });
      expect(await screen.findByText('First name is required.')).toBeInTheDocument();
      expect(screen.getByText('Username is required.')).toBeInTheDocument();
      expect(firstName).toHaveFocus();
      expect(fapi.signUp.creations).toHaveLength(0);

      await user.type(firstName, 'Alice');
      await user.type(screen.getByRole('textbox', { name: 'Username' }), 'alice');
      await user.click(continueButton());

      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      expect(fapi.signUp.creations[0].get('username')).toBe('alice');
      await codeSent();
    });

    it('flags an empty required field only once Continue is pressed', async () => {
      const { user } = await renderSignUp();

      await user.click(await screen.findByRole('textbox', { name: 'Email address' }));
      await user.tab();

      expect(screen.queryByText('Email address is required.')).not.toBeInTheDocument();

      await user.click(continueButton());

      expect(await screen.findByText('Email address is required.')).toBeInTheDocument();
    });

    it('asks for legal consent when Continue is pressed without it', async () => {
      const { fapi, user } = await renderSignUp({
        environment: environment({
          user_settings: {
            sign_up: {
              allowlist_only: false,
              progressive: true,
              captcha_enabled: false,
              mode: 'public',
              legal_consent_enabled: true,
            },
          },
        }),
      });

      await user.type(await screen.findByRole('textbox', { name: 'Email address' }), EMAIL);
      await user.type(passwordField(), PASSWORD);
      await user.click(continueButton());

      expect(await screen.findByText('Accept the terms to continue.')).toBeInTheDocument();
      expect(screen.getByRole('checkbox')).toHaveFocus();
      expect(fapi.signUp.creations).toHaveLength(0);
    });

    it('shows a try-again message when sign-ups are rate limited', async () => {
      const { user } = await renderSignUp();
      const hold = holdRequests('post', '/v1/client/sign_ups');

      await submitStart(user);
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      hold.fail('signup_rate_limit_exceeded', 'Sign-up rate limit exceeded for this instance.');

      await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent('Too many requests. Please try again in a bit.'),
      );
    });

    it('replaces the form with the blocked notice when the request is blocked', async () => {
      const { user } = await renderSignUp({
        signUp: { blocked: { trace_id: 'trace_123', title: 'Request blocked', description: 'Contact support.' } },
      });

      await submitStart(user);

      expect(await screen.findByRole('heading', { name: 'Request blocked' })).toBeInTheDocument();
      expect(screen.getByText('Contact support.')).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Email address' })).toBeNull();
    });

    it('shows the form again when it is mounted after a blocked request', async () => {
      const { user, rerender } = await renderSignUp({
        signUp: { blocked: { trace_id: 'trace_123', title: 'Request blocked', description: 'Contact support.' } },
      });

      await submitStart(user);
      await screen.findByRole('heading', { name: 'Request blocked' });

      rerender(<SignUp key='mounted again' />);

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Request blocked' })).toBeNull();
    });

    it('shows the form again when the user leaves the blocked notice and comes back', async () => {
      const { user } = await renderSignUpWithRouteProbe({
        signUp: { blocked: { trace_id: 'trace_123', title: 'Request blocked', description: 'Contact support.' } },
      });

      await submitStart(user);
      await screen.findByRole('heading', { name: 'Request blocked' });

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
      await user.click(screen.getByRole('button', { name: 'Open the start route' }));

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Request blocked' })).toBeNull();
    });
  });

  describe('verifying the email', () => {
    it('keeps Edit disabled until the first code is sent', async () => {
      const { fapi, user } = await renderSignUp();
      const hold = holdRequests('post', '/v1/client/sign_ups/:id/prepare_verification');

      await submitStart(user);
      await waitFor(() => expect(hold.requests).toHaveLength(1));

      expect(await screen.findByRole('button', { name: 'Edit email address' })).toBeDisabled();

      hold.release();
      expect(await codeSent()).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Edit email address' })).toBeEnabled();
      expect(fapi.signUp.preparations).toEqual(['email_code']);
    });

    it('checks a code typed while the code is being sent once the send returns, keeping Continue pending', async () => {
      const { user, navigate } = await renderSignUp();
      const hold = holdRequests('post', '/v1/client/sign_ups/:id/prepare_verification');
      await submitStart(user);
      await waitFor(() => expect(hold.requests).toHaveLength(1));

      await user.click(await screen.findByRole('textbox', { name: 'Verification code' }));
      await user.keyboard(VERIFICATION_CODE);

      expect(continueButton()).toHaveAttribute('aria-busy', 'true');
      hold.release();
      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(screen.queryByText(/send a verification code before/)).toBeNull();
    });

    it('shows why the code was not sent, without checking a code typed while it was being sent', async () => {
      const { user } = await renderSignUp();
      const hold = holdRequests('post', '/v1/client/sign_ups/:id/prepare_verification');
      await submitStart(user);
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      const attempt = holdRequests('post', '/v1/client/sign_ups/:id/attempt_verification');
      await user.click(await screen.findByRole('textbox', { name: 'Verification code' }));
      await user.keyboard(VERIFICATION_CODE);

      hold.fail('form_param_invalid', 'The email code could not be sent.');

      await waitFor(() => expect(continueButton()).not.toHaveAttribute('aria-busy'));
      expect(screen.getByRole('alert')).toHaveTextContent('The email code could not be sent.');
      expect(attempt.requests).toHaveLength(0);
      attempt.release();
    });

    it('checks the code already sent after a Resend fails', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      onTestFinished(() => void vi.useRealTimers());
      const { user, navigate } = await renderSignUp();
      await submitStart(user);
      await screen.findByRole('button', { name: /^Resend \(\d+\)$/ });
      await act(() => vi.advanceTimersByTimeAsync(30_000));
      const resend = holdRequests('post', '/v1/client/sign_ups/:id/prepare_verification', {}, { once: true });
      await user.click(await screen.findByRole('button', { name: 'Resend' }));
      await waitFor(() => expect(resend.requests).toHaveLength(1));
      resend.fail('too_many_requests', 'Too many requests. Please try again in a bit.');
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Too many requests.'));

      await user.click(screen.getByRole('textbox', { name: 'Verification code' }));
      await user.keyboard(VERIFICATION_CODE);

      await waitFor(() => expect(navigate).toHaveBeenCalled());
    });

    it('shows why the code could not be sent and keeps the code screen', async () => {
      const { user } = await renderSignUp();
      const hold = holdRequests('post', '/v1/client/sign_ups/:id/prepare_verification');

      await submitStart(user);
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      hold.fail('form_param_invalid', 'The email code could not be sent.');

      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The email code could not be sent.'));
      expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    });

    it('shows a wrong code on the code field and accepts the right one after', async () => {
      const { fapi, user, navigate } = await renderSignUp();

      await submitStart(user);
      await enterCode(user, '111111');

      expect(await screen.findByText('Incorrect code')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      expect(fapi.client.sessions).toHaveLength(0);

      await user.clear(screen.getByRole('textbox', { name: 'Verification code' }));
      await enterCode(user);

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.client.sessions).toHaveLength(1);
    });

    it('sends no new code after the third wrong one, and refuses a fourth try', async () => {
      const { fapi, user } = await renderSignUp();

      await submitStart(user);
      await codeSent();
      const field = screen.getByRole('textbox', { name: 'Verification code' });
      for (let tries = 1; tries <= 4; tries += 1) {
        await user.clear(field);
        await user.click(field);
        await user.keyboard('111111');
        await waitFor(() => expect(field).toBeInvalid());
      }

      expect(fapi.signUp.preparations).toEqual(['email_code']);
      expect(screen.getByText(/Too many failed attempts/)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    });

    it('returns to the form with the address kept and the password cleared when the user edits it', async () => {
      const { user } = await renderSignUp();

      await submitStart(user);
      await codeSent();
      await user.click(screen.getByRole('button', { name: 'Edit email address' }));

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(emailField()).toHaveValue(EMAIL);
      expect(passwordField()).toHaveValue('');
    });

    it('clears the password when the user gets back to the form without pressing Edit', async () => {
      const { user } = await renderSignUpWithRouteProbe();

      await submitStart(user);
      await codeSent();
      await user.click(screen.getByRole('button', { name: 'Open the start route' }));

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(emailField()).toHaveValue(EMAIL);
      expect(passwordField()).toHaveValue('');
    });

    it('clears a password typed again when the route moves to the code screen and back', async () => {
      const { user } = await renderSignUpWithRouteProbe();
      await submitStart(user);
      await codeSent();
      await user.click(screen.getByRole('button', { name: 'Open the start route' }));
      await user.type(await screen.findByLabelText('Password', { selector: 'input' }), PASSWORD);

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Open the start route' }));

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(emailField()).toHaveValue(EMAIL);
      expect(passwordField()).toHaveValue('');
    });
  });

  describe('filling in missing fields', () => {
    it('verifies the email before asking for a missing field, then completes from the continue screen', async () => {
      const { fapi, user, navigate } = await renderSignUpWithRouteProbe({
        environment: environment({ attributes: { username: { required: true } } }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }) },
      });

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
      await enterCode(user);

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Email address' })).toBeNull();
      expect(screen.queryByLabelText('Password', { selector: 'input' })).toBeNull();

      await user.type(screen.getByRole('textbox', { name: 'Username' }), 'alice');
      await user.click(continueButton());

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.signUp.updates).toHaveLength(1);
      expect(fapi.signUp.updates[0].get('username')).toBe('alice');
      expect(fapi.client.sessions).toHaveLength(1);
    });

    it('sends the password from the continue screen when the sign-up has none', async () => {
      const { fapi, user, navigate } = await renderSignUpWithRouteProbe({
        client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL }) },
      });

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
      await enterCode(user);

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      await user.type(passwordField(), PASSWORD);
      await user.click(continueButton());

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.signUp.updates).toHaveLength(1);
      expect(fapi.signUp.updates[0].get('password')).toBe(PASSWORD);
      expect(fapi.client.sessions).toHaveLength(1);
    });

    it('asks for an email or a phone number on the continue screen when the sign-up has no identifier', async () => {
      const { fapi, user } = await renderSignUpWithRouteProbe({
        environment: environment({
          attributes: { email_address: { required: false }, phone_number: { enabled: true, required: false } },
        }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ has_password: true }) },
      });

      await user.click(screen.getByRole('button', { name: 'Open the continue route' }));

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Username' })).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Use phone instead' }));
      expect(screen.queryByRole('textbox', { name: 'Email address' })).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Use email instead' }));
      await user.type(emailField(), EMAIL);
      await user.click(continueButton());

      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      expect(fapi.signUp.updates[0].get('email_address')).toBe(EMAIL);
      expect(fapi.signUp.updates[0].get('username')).toBeNull();
      await codeSent();
    });

    it('keeps the unverified email address on the continue screen so the user can change it', async () => {
      const { fapi, user } = await renderSignUpWithRouteProbe({
        environment: environment({
          attributes: { email_address: { required: false }, phone_number: { enabled: true, required: false } },
        }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ has_password: true }) },
      });

      await user.click(screen.getByRole('button', { name: 'Open the continue route' }));
      await user.type(await screen.findByRole('textbox', { name: 'Email address' }), EMAIL);
      await user.click(continueButton());
      await codeSent();
      await user.click(screen.getByRole('button', { name: 'Edit email address' }));

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(emailField()).toHaveValue(EMAIL);
      expect(screen.queryByRole('button', { name: 'Use phone instead' })).toBeNull();

      await user.clear(emailField());
      await user.type(emailField(), OTHER_EMAIL);
      await user.click(continueButton());

      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      expect(screen.getByText(OTHER_EMAIL)).toBeInTheDocument();
      await waitFor(() => expect(fapi.signUp.preparations).toEqual(['email_code', 'email_code']));
      expect(fapi.signUp.updates[1].get('email_address')).toBe(OTHER_EMAIL);
    });

    it('sends a new code when the user continues from Edit without changing the address', async () => {
      const { fapi, user } = await renderSignUpWithRouteProbe({
        environment: environment({
          attributes: { email_address: { required: false }, phone_number: { enabled: true, required: false } },
        }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ has_password: true }) },
      });

      await user.click(screen.getByRole('button', { name: 'Open the continue route' }));
      await user.type(await screen.findByRole('textbox', { name: 'Email address' }), EMAIL);
      await user.click(continueButton());
      await codeSent();
      await user.click(screen.getByRole('button', { name: 'Edit email address' }));
      await screen.findByRole('heading', { name: 'Fill in missing fields' });
      await user.click(continueButton());

      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      await waitFor(() => expect(fapi.signUp.preparations).toEqual(['email_code', 'email_code']));
    });

    it('asks for an email or a phone number on the continue screen of an instance without progressive sign-up', async () => {
      const { fapi, user } = await renderSignUpWithRouteProbe({
        environment: environment({
          attributes: {
            phone_number: {
              enabled: true,
              used_for_first_factor: true,
              first_factors: ['phone_code'],
              verifications: ['phone_code'],
            },
          },
          user_settings: {
            sign_up: {
              allowlist_only: false,
              progressive: false,
              captcha_enabled: false,
              mode: 'public',
              legal_consent_enabled: false,
            },
          },
        }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ has_password: true }) },
      });

      await user.click(screen.getByRole('button', { name: 'Open the continue route' }));

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Use phone instead' })).toBeInTheDocument();
      await user.type(emailField(), EMAIL);
      await user.click(continueButton());

      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      expect(fapi.signUp.updates[0].get('email_address')).toBe(EMAIL);
      expect(fapi.signUp.updates[0].get('phone_number')).toBeNull();
      await codeSent();
    });

    it('asks for legal consent on the continue screen when the sign-up has not accepted it', async () => {
      const { fapi, user, navigate } = await renderSignUpWithRouteProbe({
        environment: environment({
          user_settings: {
            sign_up: {
              allowlist_only: false,
              progressive: true,
              captcha_enabled: false,
              mode: 'public',
              legal_consent_enabled: true,
            },
          },
        }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }) },
      });

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
      await enterCode(user);

      expect(await screen.findByRole('heading', { name: 'Legal consent' })).toBeInTheDocument();
      await user.click(screen.getByRole('checkbox'));
      await user.click(continueButton());

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.signUp.updates[0].get('legal_accepted')).toBe('true');
    });
  });

  describe('starting over', () => {
    it('offers Start over when the sign-up needs a provider that cannot sign the user in', async () => {
      const { user } = await renderSignUp({
        environment: environment({
          user_settings: {
            social: {
              oauth_google: {
                enabled: true,
                required: true,
                authenticatable: false,
                strategy: 'oauth_google',
                name: 'Google',
                logo_url: null,
              },
            },
          },
        }),
      });

      await submitStart(user);
      await enterCode(user);

      expect(await screen.findByRole('button', { name: 'Start over' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Fill in missing fields' })).toBeNull();
    });
  });

  describe('finishing', () => {
    const ACTIVATION_ERROR = 'The session could not be activated.';
    const ACTIVATION = '/v1/client/sessions/:id/touch';

    async function failActivation(user: ReturnType<typeof userEvent.setup>) {
      const hold = holdRequests('post', ACTIVATION);
      await submitStart(user);
      await enterCode(user);
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      hold.fail('form_param_invalid', ACTIVATION_ERROR);
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ACTIVATION_ERROR));
    }

    it('keeps the code screen and shows why when the new session cannot be activated', async () => {
      const { user, navigate } = await renderSignUp();

      await failActivation(user);

      expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('activates the session when the user enters the code again after the activation failed', async () => {
      const { user, navigate } = await renderSignUp({}, {}, { signUpFallbackRedirectUrl: '/welcome' });
      await failActivation(user);
      const retry = holdRequests('post', ACTIVATION);

      const code = screen.getByRole('textbox', { name: 'Verification code' });
      await user.clear(code);
      await user.click(code);
      await user.keyboard(VERIFICATION_CODE);
      await waitFor(() => expect(retry.requests).toHaveLength(1));
      retry.release();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
    });

    it('activates the session without creating the sign-up again when Continue is pressed after the activation failed', async () => {
      const { fapi, user, navigate } = await renderSignUp(
        { environment: environment({ attributes: { email_address: { required: true, verify_at_sign_up: false } } }) },
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );
      const activation = holdRequests('post', ACTIVATION);
      await submitStart(user);
      await waitFor(() => expect(activation.requests).toHaveLength(1));
      activation.fail('form_param_invalid', ACTIVATION_ERROR);
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ACTIVATION_ERROR));
      const retry = holdRequests('post', ACTIVATION);

      await user.click(continueButton());
      await waitFor(() => expect(retry.requests).toHaveLength(1));
      retry.release();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      expect(fapi.signUp.creations).toHaveLength(1);
    });

    it('activates the session without updating the sign-up again when Continue is pressed after the activation failed', async () => {
      const { fapi, user, navigate } = await renderSignUpWithRouteProbe({
        environment: environment({ attributes: { username: { required: true } } }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }) },
      });
      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
      await enterCode(user);
      await user.type(await screen.findByRole('textbox', { name: 'Username' }), 'alice');
      const activation = holdRequests('post', ACTIVATION);
      await user.click(continueButton());
      await waitFor(() => expect(activation.requests).toHaveLength(1));
      activation.fail('form_param_invalid', ACTIVATION_ERROR);
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ACTIVATION_ERROR));
      const retry = holdRequests('post', ACTIVATION);

      await user.click(continueButton());
      await waitFor(() => expect(retry.requests).toHaveLength(1));
      retry.release();

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.signUp.updates).toHaveLength(1);
    });

    it('creates the sign-up again with the new email when the user changes it after the activation failed', async () => {
      const { fapi, user, navigate } = await renderSignUp(
        { environment: environment({ attributes: { email_address: { required: true, verify_at_sign_up: false } } }) },
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );
      const activation = holdRequests('post', ACTIVATION);
      await submitStart(user);
      await waitFor(() => expect(activation.requests).toHaveLength(1));
      activation.fail('form_param_invalid', ACTIVATION_ERROR);
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ACTIVATION_ERROR));
      const retry = holdRequests('post', ACTIVATION);

      await user.clear(emailField());
      await user.type(emailField(), OTHER_EMAIL);
      await user.click(continueButton());
      await waitFor(() => expect(retry.requests).toHaveLength(1));
      retry.release();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      expect(fapi.signUp.creations.map(body => body.get('email_address'))).toEqual([EMAIL, OTHER_EMAIL]);
    });

    it('drops the activation error when the user goes back to edit the address', async () => {
      const { user } = await renderSignUp();
      await failActivation(user);

      await user.click(screen.getByRole('button', { name: 'Edit email address' }));

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      await waitFor(() => expect(screen.queryAllByText(ACTIVATION_ERROR)).toHaveLength(0));
    });

    it.each([
      { mode: 'multi-session', seed: {} },
      { mode: 'single-session', seed: { environment: environment({ auth_config: { single_session_mode: true } }) } },
    ])('leaves once, then shows nothing and is not busy while it stays mounted in $mode mode', async ({ seed }) => {
      const { user, navigate, container, rerender } = await renderSignUp(
        seed,
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );

      await submitStart(user);
      await enterCode(user);

      await waitFor(() => expect(container).toBeEmptyDOMElement());
      rerender(<SignUp />);

      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith('/welcome');
      expect(screen.queryByRole('heading', { name: 'Create your account' })).toBeNull();
      expect(screen.queryByRole('button', { busy: true })).toBeNull();
    });

    it('shows nothing while the user signs out after finishing, then an empty start form', async () => {
      const { user, clerk, container } = await renderSignUp({}, {}, { signUpFallbackRedirectUrl: '/welcome' });
      await submitStart(user);
      await enterCode(user);
      await waitFor(() => expect(container).toBeEmptyDOMElement());
      const signOut = holdRequests('post', '/v1/client/sessions', { _method: 'DELETE' });
      const showedSomething = watchFor(() => container.firstChild !== null);

      const signedOut = clerk.signOut();
      await waitFor(() => expect(signOut.requests).toHaveLength(1));
      const showed = showedSomething();
      signOut.release();
      await signedOut;

      expect(showed).toBe(false);

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(emailField()).toHaveValue('');
      expect(passwordField()).toHaveValue('');
    });
  });

  describe('continuing to a session task', () => {
    it('shows the organization task in the same card when the new session has one', async () => {
      const { user, navigate } = await renderSignUp({ signUp: { sessionTasks: [{ key: 'choose-organization' }] } });

      await submitStart(user);
      await codeSent();
      await waitFor(() => expect(screen.queryByRole('heading', { name: 'Create your account' })).toBeNull());
      const sawStart = watchForHeading('Create your account');
      const sawSkeleton = watchFor(() => screen.queryByText('Loading organizations…') !== null);
      await enterCode(user);

      expect(await screen.findByRole('heading', { name: 'Create organization' })).toBeInTheDocument();
      expect(sawStart()).toBe(false);
      expect(sawSkeleton()).toBe(false);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('keeps the task up, pending, while signing out, after the sign-out settles, until the page changes', async () => {
      const { user, navigate } = await renderSignUp({ signUp: { sessionTasks: [{ key: 'choose-organization' }] } });

      await submitStart(user);
      await codeSent();
      await enterCode(user);
      await screen.findByRole('heading', { name: 'Create organization' });
      await user.click(screen.getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(navigate).toHaveBeenCalled());
      await act(() => Promise.resolve());

      expect(screen.getByRole('heading', { name: 'Create organization' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
    });

    it('shows start, usable, once the page has changed after signing out', async () => {
      const { user, navigate } = await renderSignUp(
        { signUp: { sessionTasks: [{ key: 'choose-organization' }] } },
        {},
        { afterSignOutUrl: '/' },
      );
      await submitStart(user);
      await codeSent();
      await enterCode(user);
      await screen.findByRole('heading', { name: 'Create organization' });
      navigate.mockImplementation(to => {
        window.history.pushState(null, '', to);
        return Promise.resolve();
      });

      await user.click(screen.getByRole('button', { name: 'Sign out' }));

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(emailField()).not.toHaveAttribute('aria-disabled', 'true');
    });

    it('holds the chooser while leaving once an organization is chosen, without showing another screen', async () => {
      const acme = fapiOrganization({ id: 'org_1', name: 'Acme', slug: 'acme' });
      const { user, navigate, clerk } = await renderSignUp(
        { signUp: { sessionTasks: [{ key: 'choose-organization' }] }, memberships: [fapiMembership(acme)] },
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );

      await submitStart(user);
      await codeSent();
      const sawEmptyList = watchForHeading('Create organization');
      await enterCode(user);
      const sawAnotherScreen = watchForHeading(/Create your account|Something went wrong/);
      await user.click(await screen.findByRole('button', { name: 'Acme' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      await waitFor(() => expect(clerk.session?.status).toBe('active'));
      await tick();
      expect(screen.getByRole('button', { name: /Acme/ })).toHaveAttribute('aria-busy', 'true');
      expect(sawEmptyList()).toBe(false);
      expect(sawAnotherScreen()).toBe(false);
    });

    it('goes to the task URL the application set', async () => {
      const { user, navigate } = await renderSignUp(
        { signUp: { sessionTasks: [{ key: 'choose-organization' }] } },
        {},
        { taskUrls: { 'choose-organization': '/onboarding/organization' } },
      );

      await submitStart(user);
      await enterCode(user);

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/onboarding/organization')));
      expect(screen.queryByRole('heading', { name: 'Create organization' })).toBeNull();
    });

    it('leaves for the sign-in reset-password task route, which then lands where the sign-up would have', async () => {
      const { user, navigate } = await renderSignUp(
        { signUp: { sessionTasks: [{ key: 'reset-password' }] } },
        { fallbackRedirectUrl: '/after-sign-up' },
      );

      await submitStart(user);
      await enterCode(user);

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('tasks/reset-password')));
      const taskUrl = new URL(String(navigate.mock.calls.at(-1)?.[0]), window.location.origin);
      const [taskPath, taskQuery = ''] = taskUrl.hash.slice(1).split('?');
      expect(taskPath).toBe('/tasks/reset-password');
      expect(new URLSearchParams(taskQuery).get('sign_in_force_redirect_url')).toBe(
        `${window.location.origin}/after-sign-up`,
      );
    });
  });

  describe('continuing to the two-step verification task', () => {
    const renderWithMfaTask = (
      sessionTasks: Array<{ key: 'setup-mfa' | 'choose-organization' }> = [{ key: 'setup-mfa' }],
      props: Parameters<typeof renderSignUp>[1] = {},
    ) => renderSignUp({ environment: mfaSignUpEnvironment(), signUp: { sessionTasks } }, props);
    const continueToApp = () => screen.getByRole('button', { name: 'Continue' });

    async function signUpToTask(user: Awaited<ReturnType<typeof renderSignUp>>['user']) {
      await submitStart(user);
      await enterCode(user);
      await setupMfaHeading();
    }

    it('shows the task in the same card after the code, without showing start or navigating', async () => {
      const { user, navigate } = await renderWithMfaTask();
      await submitStart(user);
      await codeSent();
      const sawStart = watchForHeading('Create your account');

      await enterCode(user);

      expect(await setupMfaHeading()).toBeInTheDocument();
      expect(sawStart()).toBe(false);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('keeps the backup codes up once the session is active, then lands on the after sign-up URL on Continue', async () => {
      const { user, navigate, clerk } = await renderWithMfaTask(undefined, { fallbackRedirectUrl: '/welcome' });
      await signUpToTask(user);

      await setUpAuthenticator(user);
      await waitFor(() => expect(clerk.session?.status).toBe('active'));
      await act(() => Promise.resolve());

      expect(screen.getByRole('heading', { name: AUTHENTICATOR_ENABLED })).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
      await user.click(continueToApp());
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
      expect(navigate).toHaveBeenCalledTimes(1);
    });

    it('keeps the backup codes up, Continue pending, while the browser leaves', async () => {
      const { user, navigate } = await renderWithMfaTask(undefined, { fallbackRedirectUrl: '/welcome' });
      await signUpToTask(user);
      await setUpAuthenticator(user);
      holdNavigation(navigate);

      await user.click(continueToApp());
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
      await act(() => Promise.resolve());

      expect(screen.getByRole('heading', { name: AUTHENTICATOR_ENABLED })).toBeInTheDocument();
      expect(continueToApp()).toHaveAttribute('aria-busy', 'true');
      expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
    });

    it('keeps the backup codes up, pending, while signing out from them', async () => {
      const { user, navigate } = await renderWithMfaTask();
      await signUpToTask(user);
      await setUpAuthenticator(user);
      holdNavigation(navigate);

      await user.click(screen.getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(navigate).toHaveBeenCalled());
      await act(() => Promise.resolve());

      expect(screen.getByRole('heading', { name: AUTHENTICATOR_ENABLED })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
      expect(continueToApp()).toHaveAttribute('aria-disabled', 'true');
    });

    it('shows the organization task in the same card after Continue when the session has it next', async () => {
      const { user, navigate } = await renderWithMfaTask([{ key: 'setup-mfa' }, { key: 'choose-organization' }]);
      await signUpToTask(user);
      await setUpAuthenticator(user);

      await user.click(continueToApp());

      expect(await screen.findByRole('heading', { name: 'Create organization' })).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('shows start, usable, once signed out of the task when the sign-out lands on this page', async () => {
      const { user } = await renderSignUp(
        { environment: mfaSignUpEnvironment(), signUp: { sessionTasks: [{ key: 'setup-mfa' }] } },
        {},
        { afterSignOutUrl: window.location.href },
      );
      await signUpToTask(user);

      await user.click(screen.getByRole('button', { name: 'Sign out' }));

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Continue' })).not.toHaveAttribute('aria-disabled', 'true');
    });
  });

  describe('arriving signed in', () => {
    it('leaves for the after sign-up URL without showing the form when a user is signed in, in single-session mode', async () => {
      const sawForm = watchForHeading('Create your account');
      const { navigate, rerender } = await renderSignUp(
        {
          environment: environment({ auth_config: { single_session_mode: true } }),
          client: fapiClient([signedInSession]),
        },
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
      rerender(<SignUp />);

      expect(navigate).toHaveBeenCalledTimes(1);
      expect(sawForm()).toBe(false);
    });

    it('leaves once when sign-up mounts in StrictMode', async () => {
      serveFapi({
        environment: environment({ auth_config: { single_session_mode: true } }),
        client: fapiClient([signedInSession]),
      });
      const { navigate } = await renderWithClerk(
        <StrictMode>
          <SignUp />
        </StrictMode>,
        { signUpFallbackRedirectUrl: '/welcome' },
      );

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
      await tick();

      expect(navigate).toHaveBeenCalledTimes(1);
    });

    it('leaves without resuming an unfinished sign-up when a user is signed in, in single-session mode', async () => {
      const sawForm = watchForHeading('Create your account');
      const { navigate } = await renderSignUp(
        {
          environment: environment({ auth_config: { single_session_mode: true } }),
          client: {
            ...fapiClient([signedInSession]),
            sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }),
          },
        },
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));

      expect(sawForm()).toBe(false);
    });

    it('shows the form to add another account when a user is signed in, in multi-session mode', async () => {
      const { navigate } = await renderSignUp({ client: fapiClient([signedInSession]) });

      expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(continueButton()).not.toHaveAttribute('aria-busy', 'true');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('leaves once, holding the chooser, after a visitor who arrived with the organization task pending picks one', async () => {
      const acme = fapiOrganization({ id: 'org_1', name: 'Acme', slug: 'acme' });
      const pendingSession = fapiSession({
        id: 'sess_pending',
        user: fapiUser({ id: 'user_existing' }),
        status: 'pending',
        tasks: [{ key: 'choose-organization' }],
      });
      const { user, navigate, clerk } = await renderSignUp(
        { client: fapiClient([pendingSession]), memberships: [fapiMembership(acme)] },
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );

      await user.click(await screen.findByRole('button', { name: 'Acme' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      await waitFor(() => expect(clerk.session?.status).toBe('active'));
      await tick();
      expect(navigate.mock.calls).toEqual([[expect.stringContaining('/welcome')]]);
      expect(screen.getByRole('button', { name: /Acme/ })).toHaveAttribute('aria-busy', 'true');
    });
  });

  describe('opening a route directly', () => {
    it('shows the start form when a verify route is opened before the sign-up exists', async () => {
      const { user } = await renderSignUpWithRouteProbe();

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));

      expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
      expect(emailField()).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Verify your email' })).toBeNull();
    });

    it('shows the code screen and sends no second code when a verify route is reopened while the first sends', async () => {
      const { fapi, user } = await renderSignUpWithRouteProbe();
      const hold = holdRequests('post', '/v1/client/sign_ups/:id/prepare_verification');

      await submitStart(user);
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      await user.click(screen.getByRole('button', { name: 'Open the start route' }));
      await screen.findByRole('heading', { name: 'Create your account' });

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));

      expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
      hold.release();
      await codeSent();
      expect(fapi.signUp.preparations).toEqual(['email_code']);
    });

    it('sends no second code and keeps Resend locked when a verify route is reopened with a code out', async () => {
      const { fapi, user, navigate } = await renderSignUpWithRouteProbe();

      await submitStart(user);
      await codeSent();
      await user.click(screen.getByRole('button', { name: 'Edit email address' }));
      await screen.findByRole('heading', { name: 'Create your account' });

      await user.click(screen.getByRole('button', { name: 'Open the verify route' }));
      expect(await codeSent()).toBeDisabled();
      await user.click(screen.getByRole('textbox', { name: 'Verification code' }));
      await user.keyboard(VERIFICATION_CODE);

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.signUp.preparations).toEqual(['email_code']);
    });
  });

  describe('keeping the redirect URL', () => {
    it('leaves for the redirect_url in the query after sign-up', async () => {
      visitWithQuery('?redirect_url=%2Fdashboard');
      const { user, navigate } = await renderSignUp({}, {}, { signUpFallbackRedirectUrl: '/welcome' });

      await submitStart(user);
      await enterCode(user);

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(navigate).not.toHaveBeenCalledWith(expect.stringContaining('/welcome'));
    });

    it('keeps the redirect_url from the query on the sign-in link', async () => {
      visitWithQuery('?redirect_url=%2Fdashboard');
      const { user, navigate } = await renderSignUp();

      await user.click(await screen.findByRole('button', { name: 'Sign in' }));

      const [to] = navigate.mock.lastCall ?? [''];
      expect(to).toContain('/sign-in');
      expect(decodeURIComponent(to)).toContain(`redirect_url=${window.location.origin}/dashboard`);
    });

    it('sends no redirect_url on the sign-in link when the page has none, as ui does', async () => {
      visitWithQuery('/app');
      const { user, navigate } = await renderSignUp();

      await user.click(await screen.findByRole('button', { name: 'Sign in' }));

      const [to] = navigate.mock.lastCall ?? [''];
      expect(to).toContain('/sign-in');
      expect(decodeURIComponent(to)).not.toContain('redirect_url');
    });

    it('leaves for forceRedirectUrl over the redirect_url in the query and the app-wide fallback', async () => {
      visitWithQuery('?redirect_url=%2Fdashboard');
      const { user, navigate } = await renderSignUp(
        {},
        { forceRedirectUrl: '/onboarding' },
        { signUpFallbackRedirectUrl: '/welcome' },
      );

      await submitStart(user);
      await enterCode(user);

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/onboarding')));
      expect(navigate).not.toHaveBeenCalledWith(expect.stringContaining('/dashboard'));
      expect(navigate).not.toHaveBeenCalledWith(expect.stringContaining('/welcome'));
    });

    it('leaves for fallbackRedirectUrl over the app-wide fallback when the query has no redirect_url', async () => {
      const { user, navigate } = await renderSignUp(
        {},
        { fallbackRedirectUrl: '/getting-started' },
        { signUpFallbackRedirectUrl: '/welcome' },
      );

      await submitStart(user);
      await enterCode(user);

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/getting-started')));
      expect(navigate).not.toHaveBeenCalledWith(expect.stringContaining('/welcome'));
    });

    it("sends the sign-in link to signInUrl over the app-wide sign-in URL, keeping the page's query", async () => {
      visitWithQuery('?redirect_url=%2Fdashboard&email_address=jane%40example.com');
      const { user, navigate } = await renderSignUp({}, { signInUrl: '/login' }, { signInUrl: '/sign-in' });

      await user.click(await screen.findByRole('button', { name: 'Sign in' }));

      const [to] = navigate.mock.lastCall ?? [''];
      expect(new URL(to, window.location.origin).pathname).toBe('/login');
      expect(decodeURIComponent(to)).toContain(`redirect_url=${window.location.origin}/dashboard`);
      expect(decodeURIComponent(to)).toContain('email_address=jane@example.com');
    });
  });

  describe('when sign-ups are closed', () => {
    it('shows the restricted notice and emails support from it in restricted mode', async () => {
      await renderSignUp({
        environment: environment({
          display_config: { support_email: 'help@acme.test' },
          user_settings: {
            sign_up: {
              allowlist_only: false,
              progressive: true,
              captcha_enabled: false,
              mode: 'restricted',
              legal_consent_enabled: false,
            },
          },
        }),
      });
      const navigations = captureNavigations();
      const user = userEvent.setup();

      expect(await screen.findByRole('heading', { name: 'Access restricted' })).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Email address' })).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Email support' }));

      await waitFor(() => expect(navigations).toEqual(['mailto:help@acme.test']));
    });

    it("shows the waitlist notice in waitlist mode and goes to the waitlist with the page's query kept", async () => {
      visitWithQuery('?redirect_url=%2Fdashboard&email_address=jane%40example.com');
      const { user, navigate } = await renderSignUp(
        {
          environment: environment({
            user_settings: {
              sign_up: {
                allowlist_only: false,
                progressive: true,
                captcha_enabled: false,
                mode: 'waitlist',
                legal_consent_enabled: false,
              },
            },
          }),
        },
        {},
        { waitlistUrl: '/waitlist' },
      );

      expect(await screen.findByRole('heading', { name: 'Access restricted' })).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Email address' })).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Join waitlist' }));

      const [to] = navigate.mock.lastCall ?? [''];
      expect(to).toContain('/waitlist');
      expect(decodeURIComponent(to)).toContain(`redirect_url=${window.location.origin}/dashboard`);
      expect(decodeURIComponent(to)).toContain('email_address=jane@example.com');
    });

    it("goes to the waitlistUrl it was given over the app option, keeping the page's query", async () => {
      visitWithQuery('?redirect_url=%2Fdashboard&email_address=jane%40example.com');
      const { user, navigate } = await renderSignUp(
        {
          environment: environment({
            user_settings: {
              sign_up: {
                allowlist_only: false,
                progressive: true,
                captcha_enabled: false,
                mode: 'waitlist',
                legal_consent_enabled: false,
              },
            },
          }),
        },
        { waitlistUrl: '/join' },
        { waitlistUrl: '/waitlist' },
      );

      await user.click(await screen.findByRole('button', { name: 'Join waitlist' }));

      const [to] = navigate.mock.lastCall ?? [''];
      expect(new URL(to, window.location.origin).pathname).toBe('/join');
      expect(decodeURIComponent(to)).toContain(`redirect_url=${window.location.origin}/dashboard`);
      expect(decodeURIComponent(to)).toContain('email_address=jane@example.com');
    });
  });

  describe('seeing the application logo', () => {
    it('shows one logo on every step and keeps it in place while the step changes', async () => {
      const { user } = await renderSignUp({
        environment: environment({
          display_config: { logo_image_url: 'https://img.clerk.com/acme-logo.png', home_url: 'https://acme.com' },
        }),
      });

      await screen.findByRole('heading', { name: 'Create your account' });
      const logo = screen.getByRole('img', { name: 'Acme' });
      expect(screen.getByRole('link', { name: 'Acme' })).toHaveAttribute('href', 'https://acme.com');

      await submitStart(user);
      await screen.findByRole('heading', { name: 'Verify your email' });

      expect(screen.getAllByRole('img', { name: 'Acme' })).toEqual([logo]);
    });
  });

  describe('seeing the Clerk signature', () => {
    it('signs the card when the instance is branded and carries no signature when the branding is paid off', async () => {
      const branded = await renderSignUp({ environment: environment({ display_config: { branded: true } }) });

      await screen.findByRole('heading', { name: 'Create your account' });
      expect(screen.getByText(/Secured by/)).toBeInTheDocument();
      branded.unmount();

      await renderSignUp({ environment: environment({ display_config: { branded: false } }) });

      await screen.findByRole('heading', { name: 'Create your account' });
      expect(screen.queryByText(/Secured by/)).toBeNull();
    });
  });
});
