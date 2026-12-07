import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, onTestFinished } from 'vitest';

import { holdRequests, VERIFICATION_CODE } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiSignUp,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { clear, click, press, query, type } from '../../../__tests__/testing';
import { SignUp } from '../sign-up';
import {
  codeSent,
  continueButton,
  EMAIL,
  emailField,
  enterCode,
  environment,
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
      const { fapi, navigate, clerk } = await renderSignUp({}, {}, { signUpFallbackRedirectUrl: '/welcome' });

      await submitStart();

      expect(await query.heading.wait('Verify your email')).toBeInTheDocument();
      expect(screen.getByText(EMAIL)).toBeInTheDocument();
      await waitFor(() => expect(fapi.signUp.preparations).toEqual(['email_code']));

      await enterCode();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      expect(fapi.client.sessions).toHaveLength(1);
      expect(clerk.session?.id).toBe(fapi.client.sessions[0].id);
      expect(fapi.signUp.preparations).toEqual(['email_code']);
    });

    it('shows only required fields until optional fields are asked for', async () => {
      const view = await renderSignUp();

      expect(await query.textbox.wait('Email address')).toBeInTheDocument();
      expect(query.textbox.maybe('First name')).toBeNull();
      expect(query.textbox.maybe('Username')).toBeNull();

      view.rerender(<SignUp showOptionalFields />);

      expect(await query.textbox.wait('First name')).toBeInTheDocument();
      expect(query.textbox('Username')).toBeInTheDocument();
    });

    it('sends a prefilled value for an optional field it does not show', async () => {
      const { fapi } = await renderSignUp({}, { initialValues: { firstName: 'Alice' } });

      await submitStart();
      await codeSent();

      expect(query.textbox.maybe('First name')).toBeNull();
      expect(fapi.signUp.creations[0].get('first_name')).toBe('Alice');
    });

    it('prefills the form and sends the metadata and a trimmed username', async () => {
      const { fapi } = await renderSignUp(
        { environment: environment({ attributes: { username: { required: true } } }) },
        { initialValues: { emailAddress: EMAIL }, unsafeMetadata: { plan: 'pro' } },
      );

      expect(await query.textbox.wait('Email address')).toHaveValue(EMAIL);
      await type('  alice  ', query.textbox('Username'));
      await type(PASSWORD, passwordField());
      await click(continueButton());

      await codeSent();
      const [body] = fapi.signUp.creations;
      expect(body.get('email_address')).toBe(EMAIL);
      expect(body.get('username')).toBe('alice');
      expect(body.get('unsafe_metadata')).toBe(JSON.stringify({ plan: 'pro' }));
    });

    it('locks the form while the sign-up is being created', async () => {
      await renderSignUp();
      const hold = holdRequests('post', '/v1/client/sign_ups');

      await submitStart();

      await waitFor(() => expect(emailField()).toHaveAttribute('aria-disabled', 'true'));
      expect(passwordField()).toHaveAttribute('aria-disabled', 'true');

      hold.release();

      expect(await query.heading.wait('Verify your email')).toBeInTheDocument();
      await codeSent();
    });

    it('shows a rejected email address on its field and stays on the form', async () => {
      const { fapi } = await renderSignUp({ signUp: { takenEmailAddresses: [EMAIL] } });

      await submitStart();

      expect(await query.text.wait('That email address is taken. Please try another.')).toBeInTheDocument();
      expect(query.heading('Create your account')).toBeInTheDocument();
      expect(fapi.signUp.preparations).toEqual([]);
    });

    it('checks the password while it is typed', async () => {
      await renderSignUp();

      await type('abc', await screen.findByLabelText('Password', { selector: 'input' }));

      expect(await query.text.wait('Your password must contain 8 or more characters.')).toBeInTheDocument();
    });

    it.each([
      {
        screen: 'the start form',
        open: async () => {
          const view = await renderSignUp({ environment: minimumPasswordLength(12) });
          await type(EMAIL, await query.textbox.wait('Email address'));
          return { sent: view.fapi.signUp.creations };
        },
      },
      {
        screen: 'the continue screen',
        open: async () => {
          const view = await renderSignUpWithRouteProbe({
            environment: minimumPasswordLength(12),
            client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL }) },
          });
          await click(query.button('Open the verify route'));
          await enterCode();
          expect(await query.heading.wait('Fill in missing fields')).toBeInTheDocument();
          return { sent: view.fapi.signUp.updates };
        },
      },
    ])('names the instance minimum when FAPI rejects a password as too short on $screen', async ({ open }) => {
      const { sent } = await open();

      await type(SHORT_PASSWORD, passwordField());
      await click(continueButton());

      await waitFor(() => expect(passwordField()).toBeInvalid());
      expect(passwordField()).toHaveAccessibleDescription('Your password must contain 12 or more characters.');
      expect(sent).toHaveLength(1);
    });

    it('shows a taken email address beside the password FAPI rejected with it', async () => {
      await renderSignUp({
        environment: minimumPasswordLength(12),
        signUp: { takenEmailAddresses: [EMAIL] },
      });

      await type(EMAIL, await query.textbox.wait('Email address'));
      await type(SHORT_PASSWORD, passwordField());
      await click(continueButton());

      await waitFor(() => expect(passwordField()).toBeInvalid());
      expect(passwordField()).toHaveAccessibleDescription('Your password must contain 12 or more characters.');
      expect(emailField()).toHaveAccessibleDescription('That email address is taken. Please try another.');
    });

    it('shows what FAPI suggests when it rejects a password as too weak', async () => {
      await renderSignUp({ signUp: { weakPasswords: { [PASSWORD]: ['anotherWord'] } } });

      await submitStart();

      await waitFor(() => expect(passwordField()).toBeInvalid());
      expect(passwordField()).toHaveAccessibleDescription(
        'Your password is not strong enough. Add more words that are less common.',
      );
    });

    it('asks for legal consent and sends it', async () => {
      const { fapi } = await renderSignUp({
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

      await type(EMAIL, await query.textbox.wait('Email address'));
      await type(PASSWORD, passwordField());
      await click(query.checkbox());
      await click(continueButton());

      await waitFor(() => expect(fapi.signUp.creations).toHaveLength(1));
      expect(fapi.signUp.creations[0].get('legal_accepted')).toBe('true');
      expect(await query.heading.wait('Verify your email')).toBeInTheDocument();
      await codeSent();
    });

    it('names each empty required field when Continue is pressed, and creates nothing until they are filled', async () => {
      const { fapi } = await renderSignUp({
        environment: environment({
          attributes: { first_name: { enabled: true, required: true }, username: { required: true } },
        }),
      });

      await submitStart();

      const firstName = query.textbox('First name');
      expect(await query.text.wait('First name is required.')).toBeInTheDocument();
      expect(query.text('Username is required.')).toBeInTheDocument();
      expect(firstName).toHaveFocus();
      expect(fapi.signUp.creations).toHaveLength(0);

      await type('Alice', firstName);
      await type('alice', query.textbox('Username'));
      await click(continueButton());

      expect(await query.heading.wait('Verify your email')).toBeInTheDocument();
      expect(fapi.signUp.creations[0].get('username')).toBe('alice');
      await codeSent();
    });

    it('flags an empty required field only once Continue is pressed', async () => {
      await renderSignUp();

      await click(await query.textbox.wait('Email address'));
      await press.Tab();

      expect(query.text.maybe('Email address is required.')).toBeNull();

      await click(continueButton());

      expect(await query.text.wait('Email address is required.')).toBeInTheDocument();
    });

    it('asks for legal consent when Continue is pressed without it', async () => {
      const { fapi } = await renderSignUp({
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

      await type(EMAIL, await query.textbox.wait('Email address'));
      await type(PASSWORD, passwordField());
      await click(continueButton());

      expect(await query.text.wait('Accept the terms to continue.')).toBeInTheDocument();
      expect(query.checkbox()).toHaveFocus();
      expect(fapi.signUp.creations).toHaveLength(0);
    });

    it('shows a try-again message when sign-ups are rate limited', async () => {
      await renderSignUp();
      const hold = holdRequests('post', '/v1/client/sign_ups');

      await submitStart();
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      hold.fail('signup_rate_limit_exceeded', 'Sign-up rate limit exceeded for this instance.');

      await waitFor(() => expect(query.alert()).toHaveTextContent('Too many requests. Please try again in a bit.'));
    });

    it('replaces the form with the blocked notice when the request is blocked', async () => {
      await renderSignUp({
        signUp: { blocked: { trace_id: 'trace_123', title: 'Request blocked', description: 'Contact support.' } },
      });

      await submitStart();

      expect(await query.heading.wait('Request blocked')).toBeInTheDocument();
      expect(query.text('Contact support.')).toBeInTheDocument();
      expect(query.textbox.maybe('Email address')).toBeNull();
    });

    it('shows the form again when it is mounted after a blocked request', async () => {
      const { rerender } = await renderSignUp({
        signUp: { blocked: { trace_id: 'trace_123', title: 'Request blocked', description: 'Contact support.' } },
      });

      await submitStart();
      await query.heading.wait('Request blocked');

      await rerender(<SignUp key='mounted again' />);

      expect(await query.heading.wait('Create your account')).toBeInTheDocument();
      expect(query.heading.maybe('Request blocked')).toBeNull();
    });

    it('shows the form again when the user leaves the blocked notice and comes back', async () => {
      await renderSignUpWithRouteProbe({
        signUp: { blocked: { trace_id: 'trace_123', title: 'Request blocked', description: 'Contact support.' } },
      });

      await submitStart();
      await query.heading.wait('Request blocked');

      await click(query.button('Open the verify route'));
      await click(query.button('Open the start route'));

      expect(await query.heading.wait('Create your account')).toBeInTheDocument();
      expect(query.heading.maybe('Request blocked')).toBeNull();
    });
  });

  describe('verifying the email', () => {
    it('keeps Edit disabled until the first code is sent', async () => {
      const { fapi } = await renderSignUp();
      const hold = holdRequests('post', '/v1/client/sign_ups/:id/prepare_verification');

      await submitStart();
      await waitFor(() => expect(hold.requests).toHaveLength(1));

      expect(await query.button.wait('Edit email address')).toBeDisabled();

      hold.release();
      expect(await codeSent()).toBeDisabled();
      expect(query.button('Edit email address')).toBeEnabled();
      expect(fapi.signUp.preparations).toEqual(['email_code']);
    });

    it('shows why the code could not be sent and keeps the code screen', async () => {
      await renderSignUp();
      const hold = holdRequests('post', '/v1/client/sign_ups/:id/prepare_verification');

      await submitStart();
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      hold.fail('form_param_invalid', 'The email code could not be sent.');

      await waitFor(() => expect(query.alert()).toHaveTextContent('The email code could not be sent.'));
      expect(query.heading('Verify your email')).toBeInTheDocument();
    });

    it('shows a wrong code on the code field and accepts the right one after', async () => {
      const { fapi, navigate } = await renderSignUp();

      await submitStart();
      await enterCode('111111');

      expect(await query.text.wait('Incorrect code')).toBeInTheDocument();
      expect(query.heading('Verify your email')).toBeInTheDocument();
      expect(fapi.client.sessions).toHaveLength(0);

      await clear(query.textbox('Verification code'));
      await enterCode();

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.client.sessions).toHaveLength(1);
    });

    it('sends no new code after the third wrong one, and refuses a fourth try', async () => {
      const { fapi } = await renderSignUp();

      await submitStart();
      await codeSent();
      const field = query.textbox('Verification code');
      for (let tries = 1; tries <= 4; tries += 1) {
        await clear(field);
        await click(field);
        await type('111111');
        await waitFor(() => expect(field).toBeInvalid());
      }

      expect(fapi.signUp.preparations).toEqual(['email_code']);
      expect(query.text(/Too many failed attempts/)).toBeInTheDocument();
      expect(query.heading('Verify your email')).toBeInTheDocument();
    });

    it('returns to the form with the address kept and the password cleared when the user edits it', async () => {
      await renderSignUp();

      await submitStart();
      await codeSent();
      await click(query.button('Edit email address'));

      expect(await query.heading.wait('Create your account')).toBeInTheDocument();
      expect(emailField()).toHaveValue(EMAIL);
      expect(passwordField()).toHaveValue('');
    });

    it('clears the password when the user gets back to the form without pressing Edit', async () => {
      await renderSignUpWithRouteProbe();

      await submitStart();
      await codeSent();
      await click(query.button('Open the start route'));

      expect(await query.heading.wait('Create your account')).toBeInTheDocument();
      expect(emailField()).toHaveValue(EMAIL);
      expect(passwordField()).toHaveValue('');
    });

    it('clears a password typed again when the route moves to the code screen and back', async () => {
      await renderSignUpWithRouteProbe();
      await submitStart();
      await codeSent();
      await click(query.button('Open the start route'));
      await type(PASSWORD, await screen.findByLabelText('Password', { selector: 'input' }));

      await click(query.button('Open the verify route'));
      expect(await query.heading.wait('Verify your email')).toBeInTheDocument();
      await click(query.button('Open the start route'));

      expect(await query.heading.wait('Create your account')).toBeInTheDocument();
      expect(emailField()).toHaveValue(EMAIL);
      expect(passwordField()).toHaveValue('');
    });
  });

  describe('filling in missing fields', () => {
    it('verifies the email before asking for a missing field, then completes from the continue screen', async () => {
      const { fapi, navigate } = await renderSignUpWithRouteProbe({
        environment: environment({ attributes: { username: { required: true } } }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }) },
      });

      await click(query.button('Open the verify route'));
      await enterCode();

      expect(await query.heading.wait('Fill in missing fields')).toBeInTheDocument();
      expect(query.textbox.maybe('Email address')).toBeNull();
      expect(screen.queryByLabelText('Password', { selector: 'input' })).toBeNull();

      await type('alice', query.textbox('Username'));
      await click(continueButton());

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.signUp.updates).toHaveLength(1);
      expect(fapi.signUp.updates[0].get('username')).toBe('alice');
      expect(fapi.client.sessions).toHaveLength(1);
    });

    it('sends the password from the continue screen when the sign-up has none', async () => {
      const { fapi, navigate } = await renderSignUpWithRouteProbe({
        client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL }) },
      });

      await click(query.button('Open the verify route'));
      await enterCode();

      expect(await query.heading.wait('Fill in missing fields')).toBeInTheDocument();
      await type(PASSWORD, passwordField());
      await click(continueButton());

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.signUp.updates).toHaveLength(1);
      expect(fapi.signUp.updates[0].get('password')).toBe(PASSWORD);
      expect(fapi.client.sessions).toHaveLength(1);
    });

    it('asks for an email or a phone number on the continue screen when the sign-up has no identifier', async () => {
      const { fapi } = await renderSignUpWithRouteProbe({
        environment: environment({
          attributes: { email_address: { required: false }, phone_number: { enabled: true, required: false } },
        }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ has_password: true }) },
      });

      await click(query.button('Open the continue route'));

      expect(await query.heading.wait('Fill in missing fields')).toBeInTheDocument();
      expect(query.textbox.maybe('Username')).toBeNull();
      await click(query.button('Use phone instead'));
      expect(query.textbox.maybe('Email address')).toBeNull();
      await click(query.button('Use email instead'));
      await type(EMAIL, emailField());
      await click(continueButton());

      expect(await query.heading.wait('Verify your email')).toBeInTheDocument();
      expect(fapi.signUp.updates[0].get('email_address')).toBe(EMAIL);
      expect(fapi.signUp.updates[0].get('username')).toBeNull();
      await codeSent();
    });

    it('keeps the unverified email address on the continue screen so the user can change it', async () => {
      const { fapi } = await renderSignUpWithRouteProbe({
        environment: environment({
          attributes: { email_address: { required: false }, phone_number: { enabled: true, required: false } },
        }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ has_password: true }) },
      });

      await click(query.button('Open the continue route'));
      await type(EMAIL, await query.textbox.wait('Email address'));
      await click(continueButton());
      await codeSent();
      await click(query.button('Edit email address'));

      expect(await query.heading.wait('Fill in missing fields')).toBeInTheDocument();
      expect(emailField()).toHaveValue(EMAIL);
      expect(query.button.maybe('Use phone instead')).toBeNull();

      await clear(emailField());
      await type(OTHER_EMAIL, emailField());
      await click(continueButton());

      expect(await query.heading.wait('Verify your email')).toBeInTheDocument();
      expect(screen.getByText(OTHER_EMAIL)).toBeInTheDocument();
      await waitFor(() => expect(fapi.signUp.preparations).toEqual(['email_code', 'email_code']));
      expect(fapi.signUp.updates[1].get('email_address')).toBe(OTHER_EMAIL);
    });

    it('sends a new code when the user continues from Edit without changing the address', async () => {
      const { fapi } = await renderSignUpWithRouteProbe({
        environment: environment({
          attributes: { email_address: { required: false }, phone_number: { enabled: true, required: false } },
        }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ has_password: true }) },
      });

      await click(query.button('Open the continue route'));
      await type(EMAIL, await query.textbox.wait('Email address'));
      await click(continueButton());
      await codeSent();
      await click(query.button('Edit email address'));
      await query.heading.wait('Fill in missing fields');
      await click(continueButton());

      expect(await query.heading.wait('Verify your email')).toBeInTheDocument();
      await waitFor(() => expect(fapi.signUp.preparations).toEqual(['email_code', 'email_code']));
    });

    it('asks for an email or a phone number on the continue screen of an instance without progressive sign-up', async () => {
      const { fapi } = await renderSignUpWithRouteProbe({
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

      await click(query.button('Open the continue route'));

      expect(await query.heading.wait('Fill in missing fields')).toBeInTheDocument();
      expect(query.button('Use phone instead')).toBeInTheDocument();
      await type(EMAIL, emailField());
      await click(continueButton());

      expect(await query.heading.wait('Verify your email')).toBeInTheDocument();
      expect(fapi.signUp.updates[0].get('email_address')).toBe(EMAIL);
      expect(fapi.signUp.updates[0].get('phone_number')).toBeNull();
      await codeSent();
    });

    it('asks for legal consent on the continue screen when the sign-up has not accepted it', async () => {
      const { fapi, navigate } = await renderSignUpWithRouteProbe({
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

      await click(query.button('Open the verify route'));
      await enterCode();

      expect(await query.heading.wait('Legal consent')).toBeInTheDocument();
      await click(query.checkbox());
      await click(continueButton());

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.signUp.updates[0].get('legal_accepted')).toBe('true');
    });
  });

  describe('starting over', () => {
    it('offers Start over when the sign-up needs a provider that cannot sign the user in', async () => {
      await renderSignUp({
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

      await submitStart();
      await enterCode();

      expect(await query.button.wait('Start over')).toBeInTheDocument();
      expect(query.heading.maybe('Fill in missing fields')).toBeNull();
    });
  });

  describe('finishing', () => {
    const ACTIVATION_ERROR = 'The session could not be activated.';
    const ACTIVATION = '/v1/client/sessions/:id/touch';

    async function failActivation() {
      const hold = holdRequests('post', ACTIVATION);
      await submitStart();
      await enterCode();
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      hold.fail('form_param_invalid', ACTIVATION_ERROR);
      await waitFor(() => expect(query.alert()).toHaveTextContent(ACTIVATION_ERROR));
    }

    it('keeps the code screen and shows why when the new session cannot be activated', async () => {
      const { navigate } = await renderSignUp();

      await failActivation();

      expect(query.heading('Verify your email')).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('activates the session when the user enters the code again after the activation failed', async () => {
      const { navigate } = await renderSignUp({}, {}, { signUpFallbackRedirectUrl: '/welcome' });
      await failActivation();
      const retry = holdRequests('post', ACTIVATION);

      const code = query.textbox('Verification code');
      await clear(code);
      await click(code);
      await type(VERIFICATION_CODE);
      await waitFor(() => expect(retry.requests).toHaveLength(1));
      retry.release();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
    });

    it('activates the session without creating the sign-up again when Continue is pressed after the activation failed', async () => {
      const { fapi, navigate } = await renderSignUp(
        { environment: environment({ attributes: { email_address: { required: true, verify_at_sign_up: false } } }) },
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );
      const activation = holdRequests('post', ACTIVATION);
      await submitStart();
      await waitFor(() => expect(activation.requests).toHaveLength(1));
      activation.fail('form_param_invalid', ACTIVATION_ERROR);
      await waitFor(() => expect(query.alert()).toHaveTextContent(ACTIVATION_ERROR));
      const retry = holdRequests('post', ACTIVATION);

      await click(continueButton());
      await waitFor(() => expect(retry.requests).toHaveLength(1));
      retry.release();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      expect(fapi.signUp.creations).toHaveLength(1);
    });

    it('activates the session without updating the sign-up again when Continue is pressed after the activation failed', async () => {
      const { fapi, navigate } = await renderSignUpWithRouteProbe({
        environment: environment({ attributes: { username: { required: true } } }),
        client: { ...fapiClient(), sign_up: fapiSignUp({ email_address: EMAIL, has_password: true }) },
      });
      await click(query.button('Open the verify route'));
      await enterCode();
      await type('alice', await query.textbox.wait('Username'));
      const activation = holdRequests('post', ACTIVATION);
      await click(continueButton());
      await waitFor(() => expect(activation.requests).toHaveLength(1));
      activation.fail('form_param_invalid', ACTIVATION_ERROR);
      await waitFor(() => expect(query.alert()).toHaveTextContent(ACTIVATION_ERROR));
      const retry = holdRequests('post', ACTIVATION);

      await click(continueButton());
      await waitFor(() => expect(retry.requests).toHaveLength(1));
      retry.release();

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.signUp.updates).toHaveLength(1);
    });

    it('creates the sign-up again with the new email when the user changes it after the activation failed', async () => {
      const { fapi, navigate } = await renderSignUp(
        { environment: environment({ attributes: { email_address: { required: true, verify_at_sign_up: false } } }) },
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );
      const activation = holdRequests('post', ACTIVATION);
      await submitStart();
      await waitFor(() => expect(activation.requests).toHaveLength(1));
      activation.fail('form_param_invalid', ACTIVATION_ERROR);
      await waitFor(() => expect(query.alert()).toHaveTextContent(ACTIVATION_ERROR));
      const retry = holdRequests('post', ACTIVATION);

      await clear(emailField());
      await type(OTHER_EMAIL, emailField());
      await click(continueButton());
      await waitFor(() => expect(retry.requests).toHaveLength(1));
      retry.release();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      expect(fapi.signUp.creations.map(body => body.get('email_address'))).toEqual([EMAIL, OTHER_EMAIL]);
    });

    it('drops the activation error when the user goes back to edit the address', async () => {
      await renderSignUp();
      await failActivation();

      await click(query.button('Edit email address'));

      expect(await query.heading.wait('Create your account')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryAllByText(ACTIVATION_ERROR)).toHaveLength(0));
    });

    it.each([
      { mode: 'multi-session', seed: {} },
      { mode: 'single-session', seed: { environment: environment({ auth_config: { single_session_mode: true } }) } },
    ])('leaves once, then shows nothing and is not busy while it stays mounted in $mode mode', async ({ seed }) => {
      const { navigate, container, rerender } = await renderSignUp(seed, {}, { signUpFallbackRedirectUrl: '/welcome' });

      await submitStart();
      await enterCode();

      await waitFor(() => expect(container).toBeEmptyDOMElement());
      await rerender(<SignUp />);

      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith('/welcome');
      expect(query.heading.maybe('Create your account')).toBeNull();
      expect(screen.queryByRole('button', { busy: true })).toBeNull();
    });

    it('shows nothing while the user signs out after finishing, then an empty start form', async () => {
      const { clerk, container } = await renderSignUp({}, {}, { signUpFallbackRedirectUrl: '/welcome' });
      await submitStart();
      await enterCode();
      await waitFor(() => expect(container).toBeEmptyDOMElement());
      const signOut = holdRequests('post', '/v1/client/sessions', { _method: 'DELETE' });
      const showedSomething = watchFor(() => container.firstChild !== null);

      const signedOut = clerk.signOut();
      await waitFor(() => expect(signOut.requests).toHaveLength(1));
      const showed = showedSomething();
      signOut.release();
      await signedOut;

      expect(showed).toBe(false);

      expect(await query.heading.wait('Create your account')).toBeInTheDocument();
      expect(emailField()).toHaveValue('');
      expect(passwordField()).toHaveValue('');
    });
  });

  describe('continuing to a session task', () => {
    it('shows the organization task in the same card when the new session has one', async () => {
      const { navigate } = await renderSignUp({ signUp: { sessionTasks: [{ key: 'choose-organization' }] } });

      await submitStart();
      await codeSent();
      await waitFor(() => expect(query.heading.maybe('Create your account')).toBeNull());
      const sawStart = watchForHeading('Create your account');
      const sawSkeleton = watchFor(() => query.text.maybe('Loading organizations…') !== null);
      await enterCode();

      expect(await query.heading.wait('Create organization')).toBeInTheDocument();
      expect(sawStart()).toBe(false);
      expect(sawSkeleton()).toBe(false);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('leaves once an organization is chosen, without showing the create screen or another screen', async () => {
      const acme = fapiOrganization({ id: 'org_1', name: 'Acme', slug: 'acme' });
      const { navigate, container } = await renderSignUp(
        { signUp: { sessionTasks: [{ key: 'choose-organization' }] }, memberships: [fapiMembership(acme)] },
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );

      await submitStart();
      await codeSent();
      const sawEmptyList = watchForHeading('Create organization');
      await enterCode();
      const sawAnotherScreen = watchForHeading(/Create your account|Something went wrong/);
      await click(await query.button.wait('Acme'));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      await waitFor(() => expect(container).toBeEmptyDOMElement());
      expect(sawEmptyList()).toBe(false);
      expect(sawAnotherScreen()).toBe(false);
    });

    it('goes to the task URL the application set', async () => {
      const { navigate } = await renderSignUp(
        { signUp: { sessionTasks: [{ key: 'choose-organization' }] } },
        {},
        { taskUrls: { 'choose-organization': '/onboarding/organization' } },
      );

      await submitStart();
      await enterCode();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/onboarding/organization')));
      expect(query.heading.maybe('Create organization')).toBeNull();
    });

    it('leaves for the sign-in task route for a task it does not show', async () => {
      const { navigate } = await renderSignUp({ signUp: { sessionTasks: [{ key: 'setup-mfa' }] } });

      await submitStart();
      await enterCode();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('tasks/setup-mfa')));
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
      await rerender(<SignUp />);

      expect(navigate).toHaveBeenCalledTimes(1);
      expect(sawForm()).toBe(false);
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

      expect(await query.heading.wait('Create your account')).toBeInTheDocument();
      expect(continueButton()).not.toHaveAttribute('aria-busy', 'true');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('leaves once and shows nothing after a visitor who arrived with the organization task pending picks one', async () => {
      const acme = fapiOrganization({ id: 'org_1', name: 'Acme', slug: 'acme' });
      const pendingSession = fapiSession({
        id: 'sess_pending',
        user: fapiUser({ id: 'user_existing' }),
        status: 'pending',
        tasks: [{ key: 'choose-organization' }],
      });
      const { navigate, container } = await renderSignUp(
        { client: fapiClient([pendingSession]), memberships: [fapiMembership(acme)] },
        {},
        { signUpFallbackRedirectUrl: '/welcome' },
      );

      await click(await query.button.wait('Acme'));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      await waitFor(() => expect(container).toBeEmptyDOMElement());
      expect(navigate.mock.calls).toEqual([[expect.stringContaining('/welcome')]]);
      expect(container).toBeEmptyDOMElement();
    });
  });

  describe('opening a route directly', () => {
    it('shows the start form when a verify route is opened before the sign-up exists', async () => {
      await renderSignUpWithRouteProbe();

      await click(query.button('Open the verify route'));

      expect(query.heading('Create your account')).toBeInTheDocument();
      expect(emailField()).toBeInTheDocument();
      expect(query.heading.maybe('Verify your email')).toBeNull();
    });

    it('shows the code screen and sends no second code when a verify route is reopened while the first sends', async () => {
      const { fapi } = await renderSignUpWithRouteProbe();
      const hold = holdRequests('post', '/v1/client/sign_ups/:id/prepare_verification');

      await submitStart();
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      await click(query.button('Open the start route'));
      await query.heading.wait('Create your account');

      await click(query.button('Open the verify route'));

      expect(await query.heading.wait('Verify your email')).toBeInTheDocument();
      hold.release();
      await codeSent();
      expect(fapi.signUp.preparations).toEqual(['email_code']);
    });

    it('sends no second code and keeps Resend locked when a verify route is reopened with a code out', async () => {
      const { fapi, navigate } = await renderSignUpWithRouteProbe();

      await submitStart();
      await codeSent();
      await click(query.button('Edit email address'));
      await query.heading.wait('Create your account');

      await click(query.button('Open the verify route'));
      expect(await codeSent()).toBeDisabled();
      await click(query.textbox('Verification code'));
      await type(VERIFICATION_CODE);

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(fapi.signUp.preparations).toEqual(['email_code']);
    });
  });

  describe('keeping the redirect URL', () => {
    it('leaves for the redirect_url in the query after sign-up', async () => {
      visitWithQuery('?redirect_url=%2Fdashboard');
      const { navigate } = await renderSignUp({}, {}, { signUpFallbackRedirectUrl: '/welcome' });

      await submitStart();
      await enterCode();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(navigate).not.toHaveBeenCalledWith(expect.stringContaining('/welcome'));
    });

    it('keeps the redirect_url from the query on the sign-in link', async () => {
      visitWithQuery('?redirect_url=%2Fdashboard');
      const { navigate } = await renderSignUp();

      await click(await query.button.wait('Sign in'));

      const [to] = navigate.mock.lastCall ?? [''];
      expect(to).toContain('/sign-in');
      expect(decodeURIComponent(to)).toContain(`redirect_url=${window.location.origin}/dashboard`);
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

      expect(await query.heading.wait('Access restricted')).toBeInTheDocument();
      expect(query.textbox.maybe('Email address')).toBeNull();

      await click(query.button('Email support'));

      await waitFor(() => expect(navigations).toEqual(['mailto:help@acme.test']));
    });

    it('shows the waitlist notice in waitlist mode and goes to the waitlist with the redirect_url kept', async () => {
      visitWithQuery('?redirect_url=%2Fdashboard');
      const { navigate } = await renderSignUp(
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

      expect(await query.heading.wait('Access restricted')).toBeInTheDocument();
      expect(query.textbox.maybe('Email address')).toBeNull();

      await click(query.button('Join waitlist'));

      const [to] = navigate.mock.lastCall ?? [''];
      expect(to).toContain('/waitlist');
      expect(decodeURIComponent(to)).toContain('redirect_url=/dashboard');
    });
  });

  describe('seeing the application logo', () => {
    it('shows one logo on every step and keeps it in place while the step changes', async () => {
      await renderSignUp({
        environment: environment({
          display_config: { logo_image_url: 'https://img.clerk.com/acme-logo.png', home_url: 'https://acme.com' },
        }),
      });

      await query.heading.wait('Create your account');
      const logo = query.img('Acme');
      expect(query.link('Acme')).toHaveAttribute('href', 'https://acme.com');

      await submitStart();
      await query.heading.wait('Verify your email');

      expect(query.img.all('Acme')).toEqual([logo]);
    });
  });

  describe('seeing the Clerk signature', () => {
    it('signs the card when the instance is branded and carries no signature when the branding is paid off', async () => {
      const branded = await renderSignUp({ environment: environment({ display_config: { branded: true } }) });

      await query.heading.wait('Create your account');
      expect(query.text(/Secured by/)).toBeInTheDocument();
      branded.unmount();

      await renderSignUp({ environment: environment({ display_config: { branded: false } }) });

      await query.heading.wait('Create your account');
      expect(query.text.maybe(/Secured by/)).toBeNull();
    });
  });
});
