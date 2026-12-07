import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { holdRequests, VERIFICATION_CODE } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEnvironment,
  type FapiEnvironmentOverrides,
  fapiSignUp,
} from '../../../__tests__/feature/fapi';
import { clear, click, query, type } from '../../../__tests__/testing';
import { codeSent, continueButton, enterCode, renderSignUp, renderSignUpWithRouteProbe } from './sign-up.fixtures';

function phoneEnvironment(authConfig: FapiEnvironmentOverrides['auth_config'] = {}) {
  return fapiEnvironment({
    attributes: {
      email_address: { enabled: false },
      password: { enabled: false },
      phone_number: {
        enabled: true,
        required: true,
        verifications: ['phone_code'],
        used_for_first_factor: true,
        first_factors: ['phone_code'],
        verify_at_sign_up: true,
        channels: ['sms', 'whatsapp'],
      },
    },
    auth_config: authConfig,
  });
}

describe('choosing SMS or WhatsApp for the phone code', () => {
  it('sends the phone code by SMS by default', async () => {
    const { fapi } = await renderSignUp({ environment: phoneEnvironment() });

    await type('5555550123', await query.textbox.wait('Phone number'));
    await click(continueButton());

    expect(await query.heading.wait('Verify your phone')).toBeInTheDocument();
    await codeSent();
    expect(fapi.signUp.creations[0].get('strategy')).toBeNull();
    expect(fapi.signUp.preparations).toEqual(['phone_code:sms']);
  });

  it('sends the phone code over WhatsApp when the user picks it, then signs them up', async () => {
    const { fapi, navigate } = await renderSignUp({ environment: phoneEnvironment() });

    await click(await query.button.wait(/WhatsApp/));
    expect(await query.heading.wait(/with WhatsApp/)).toBeInTheDocument();
    await type('5555550123', query.textbox('WhatsApp phone number'));
    await click(continueButton());

    expect(await query.heading.wait('Verify your WhatsApp')).toBeInTheDocument();
    expect(fapi.signUp.creations).toHaveLength(1);
    expect(fapi.signUp.creations[0].get('strategy')).toBe('phone_code');
    expect(fapi.signUp.creations[0].get('channel')).toBe('whatsapp');
    expect(fapi.signUp.preparations).toEqual(['phone_code:whatsapp']);

    await click(query.textbox('Verification code'));
    await type(VERIFICATION_CODE);

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(fapi.client.sessions).toHaveLength(1);
  });

  it("sends the phone code over the channel the instance prefers for the number's country", async () => {
    const { fapi } = await renderSignUp({
      environment: phoneEnvironment({ preferred_channels: { US: 'whatsapp' } }),
    });

    await type('5555550123', await query.textbox.wait('Phone number'));
    await click(continueButton());

    expect(await query.heading.wait('Verify your WhatsApp')).toBeInTheDocument();
    await waitFor(() => expect(fapi.signUp.preparations).toEqual(['phone_code:whatsapp']));
    expect(fapi.signUp.creations[0].get('channel')).toBe('whatsapp');
  });

  it('shows the SMS code screen when FAPI sends the code by SMS instead of WhatsApp', async () => {
    await renderSignUp({
      environment: phoneEnvironment(),
      signUp: { whatsAppQuotaExceeded: true },
    });

    await click(await query.button.wait(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());

    expect(await query.heading.wait('Verify your phone')).toBeInTheDocument();
    expect(query.button.maybe('Send code via SMS instead')).toBeNull();
    await codeSent();
  });

  it('offers no WhatsApp on the continue screen and sends a code entered there by SMS', async () => {
    const { fapi } = await renderSignUpWithRouteProbe({
      environment: phoneEnvironment({ preferred_channels: { US: 'whatsapp' } }),
      client: { ...fapiClient(), sign_up: fapiSignUp({}) },
    });

    await click(query.button('Open the continue route'));

    expect(await query.heading.wait('Fill in missing fields')).toBeInTheDocument();
    expect(query.button.maybe(/WhatsApp/)).toBeNull();
    await type('5555550123', query.textbox('Phone number'));
    await click(continueButton());

    await codeSent();
    expect(fapi.signUp.preparations).toEqual(['phone_code:sms']);
  });

  it('keeps Continue disabled on the WhatsApp phone screen until the phone number is filled', async () => {
    const { fapi } = await renderSignUp({ environment: phoneEnvironment() });

    await click(await query.button.wait(/WhatsApp/));
    await query.heading.wait(/with WhatsApp/);
    await click(continueButton());

    expect(continueButton()).toHaveAttribute('aria-disabled', 'true');
    expect(fapi.signUp.creations).toHaveLength(0);
    await type('5555550123', query.textbox('WhatsApp phone number'));
    expect(continueButton()).not.toHaveAttribute('aria-disabled');
  });

  it('sends a prefilled value the WhatsApp phone screen does not show', async () => {
    const { fapi } = await renderSignUp(
      {
        environment: fapiEnvironment({
          attributes: {
            email_address: { enabled: false },
            password: { enabled: false },
            first_name: { enabled: true, required: false },
            phone_number: {
              enabled: true,
              required: true,
              verifications: ['phone_code'],
              used_for_first_factor: true,
              first_factors: ['phone_code'],
              verify_at_sign_up: true,
              channels: ['sms', 'whatsapp'],
            },
          },
        }),
      },
      { initialValues: { firstName: 'Ada' } },
    );

    await click(await query.button.wait(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());

    await codeSent();
    expect(fapi.signUp.creations[0].get('first_name')).toBe('Ada');
  });

  it('sends the details typed on the start form with the WhatsApp phone number', async () => {
    const { fapi } = await renderSignUp(
      {
        environment: fapiEnvironment({
          attributes: {
            email_address: { enabled: false },
            password: { enabled: false },
            username: { enabled: true, required: true },
            first_name: { enabled: true, required: false },
            phone_number: {
              enabled: true,
              required: true,
              verifications: ['phone_code'],
              used_for_first_factor: true,
              first_factors: ['phone_code'],
              verify_at_sign_up: true,
              channels: ['sms', 'whatsapp'],
            },
          },
        }),
      },
      { showOptionalFields: true },
    );

    await type('Ada', await query.textbox.wait(/First name/));
    await type('ada', query.textbox('Username'));
    await click(query.button(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());

    expect(await query.heading.wait('Verify your WhatsApp')).toBeInTheDocument();
    expect(fapi.signUp.creations).toHaveLength(1);
    expect(fapi.signUp.creations[0].get('first_name')).toBe('Ada');
    expect(fapi.signUp.creations[0].get('username')).toBe('ada');
    expect(fapi.signUp.creations[0].get('phone_number')).toBe('+15555550123');
  });

  it('signs up with the WhatsApp phone number alone when the instance asks for an email or a phone number', async () => {
    const { fapi } = await renderSignUp({
      environment: fapiEnvironment({
        attributes: {
          email_address: { required: false },
          password: { enabled: false },
          phone_number: {
            enabled: true,
            required: false,
            verifications: ['phone_code'],
            used_for_first_factor: true,
            first_factors: ['phone_code'],
            verify_at_sign_up: true,
            channels: ['sms', 'whatsapp'],
          },
        },
      }),
    });

    await type('ada@example.com', await query.textbox.wait('Email address'));
    await click(query.button(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());

    expect(await query.heading.wait('Verify your WhatsApp')).toBeInTheDocument();
    expect(fapi.signUp.creations).toHaveLength(1);
    expect(fapi.signUp.creations[0].get('phone_number')).toBe('+15555550123');
    expect(fapi.signUp.creations[0].has('email_address')).toBe(false);
  });

  it('sends the code to the number the user changed a prefilled phone to on the WhatsApp phone screen', async () => {
    const { fapi } = await renderSignUp(
      {
        environment: fapiEnvironment({
          attributes: {
            email_address: { enabled: true, required: true },
            password: { enabled: false },
            phone_number: {
              enabled: true,
              required: false,
              verifications: ['phone_code'],
              used_for_first_factor: true,
              first_factors: ['phone_code'],
              verify_at_sign_up: true,
              channels: ['sms', 'whatsapp'],
            },
          },
        }),
      },
      { initialValues: { phoneNumber: '+15555550100' } },
    );

    await type('alice@example.com', await query.textbox.wait('Email address'));
    await click(query.button(/WhatsApp/));
    const phone = await query.textbox.wait('WhatsApp phone number');
    await clear(phone);
    await type('5555550123', phone);
    await click(continueButton());

    await waitFor(() => expect(fapi.signUp.creations).toHaveLength(1));
    expect(fapi.signUp.creations[0].get('phone_number')).toBe('+15555550123');
    expect(fapi.signUp.creations[0].get('channel')).toBe('whatsapp');
  });
});

describe('changing the channel or the number from the WhatsApp code screen', () => {
  it('locks the code screen while switching the code to SMS', async () => {
    await renderSignUp({ environment: phoneEnvironment() });

    await click(await query.button.wait(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());
    await codeSent();
    const hold = holdRequests('post', '/v1/client/sign_ups/:id/prepare_verification');
    await click(query.button('Send code via SMS instead'));
    await waitFor(() => expect(hold.requests).toHaveLength(1));

    expect(query.button('Send code via SMS instead')).toBeDisabled();
    hold.release();
    expect(await query.heading.wait('Verify your phone')).toBeInTheDocument();
    await codeSent();
  });

  it('keeps the typed code when Send code via SMS is pressed while a WhatsApp resend is still sending', async () => {
    const { fapi } = await renderSignUp({ environment: phoneEnvironment() });
    const typedCode = () =>
      screen
        .getAllByRole('textbox')
        .map(slot => (slot as HTMLInputElement).value)
        .join('');
    await click(await query.button.wait(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());
    await codeSent();
    vi.useFakeTimers({ shouldAdvanceTime: true });

    try {
      await act(() => vi.advanceTimersByTimeAsync(30_000));
      const hold = holdRequests('post', '/v1/client/sign_ups/:id/prepare_verification');
      await click(await query.button.wait('Resend'));
      await waitFor(() => expect(hold.requests).toHaveLength(1));
      await click(query.textbox('Verification code'));
      await type('12');
      await click(query.button('Send code via SMS instead'));

      expect(typedCode()).toBe('12');
      hold.release();
      await codeSent();
      expect(fapi.signUp.preparations).toEqual(['phone_code:whatsapp', 'phone_code:whatsapp']);
      expect(query.heading('Verify your WhatsApp')).toBeInTheDocument();
      expect(typedCode()).toBe('12');
    } finally {
      vi.useRealTimers();
    }
  });

  it('leaves a wrong WhatsApp code error behind when the code is sent by SMS instead', async () => {
    const { fapi } = await renderSignUp({ environment: phoneEnvironment() });
    await click(await query.button.wait(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());
    await enterCode('111111');
    expect(await query.text.wait('Incorrect code')).toBeInTheDocument();

    await click(query.button('Send code via SMS instead'));

    expect(await query.heading.wait('Verify your phone')).toBeInTheDocument();
    await waitFor(() => expect(fapi.signUp.preparations).toEqual(['phone_code:whatsapp', 'phone_code:sms']));
    await waitFor(() => expect(query.text.maybe('Incorrect code')).toBeNull());
    expect(query.textbox('Verification code')).toHaveValue('');
  });

  it('returns to the main form when the phone number is edited from the WhatsApp code screen', async () => {
    await renderSignUp({ environment: phoneEnvironment() });

    await click(await query.button.wait(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());
    await codeSent();
    await click(query.button('Edit phone number'));

    expect(await query.heading.wait('Create your account')).toBeInTheDocument();
    expect(query.heading.maybe(/with WhatsApp/)).toBeNull();
  });

  it('returns to the main form when the user gets back to the start route without pressing Edit', async () => {
    await renderSignUpWithRouteProbe({ environment: phoneEnvironment() });

    await click(await query.button.wait(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());
    await codeSent();
    await click(query.button('Open the start route'));

    expect(await query.heading.wait('Create your account')).toBeInTheDocument();
    expect(query.heading.maybe(/with WhatsApp/)).toBeNull();
  });
});

describe('resending the phone code', () => {
  it('resends the phone code over WhatsApp from the WhatsApp code screen', async () => {
    const { fapi } = await renderSignUp({ environment: phoneEnvironment() });
    await click(await query.button.wait(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());
    await codeSent();
    vi.useFakeTimers({ shouldAdvanceTime: true });

    try {
      await click(query.textbox('Verification code'));
      await type('12');
      await act(() => vi.advanceTimersByTimeAsync(30_000));
      await click(await query.button.wait('Resend'));

      await waitFor(() => expect(fapi.signUp.preparations).toEqual(['phone_code:whatsapp', 'phone_code:whatsapp']));
      expect(query.textbox('Verification code')).toHaveValue('');
      expect(query.heading('Verify your WhatsApp')).toBeInTheDocument();
      await codeSent();
    } finally {
      vi.useRealTimers();
    }
  });

  it('resends the phone code by SMS after switching to SMS from the WhatsApp code screen', async () => {
    const { fapi } = await renderSignUp({ environment: phoneEnvironment() });
    await click(await query.button.wait(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());
    await codeSent();
    await click(query.button('Send code via SMS instead'));
    expect(await query.heading.wait('Verify your phone')).toBeInTheDocument();
    await codeSent();
    vi.useFakeTimers({ shouldAdvanceTime: true });

    try {
      await act(() => vi.advanceTimersByTimeAsync(30_000));
      await click(await query.button.wait('Resend'));

      await waitFor(() =>
        expect(fapi.signUp.preparations).toEqual(['phone_code:whatsapp', 'phone_code:sms', 'phone_code:sms']),
      );
      expect(query.heading('Verify your phone')).toBeInTheDocument();
      await codeSent();
    } finally {
      vi.useRealTimers();
    }
  });

  it('starts the resend countdown after a code fails to send', async () => {
    await renderSignUp({ environment: phoneEnvironment() });
    const hold = holdRequests('post', '/v1/client/sign_ups/:id/prepare_verification');

    await type('5555550123', await query.textbox.wait('Phone number'));
    await click(continueButton());
    await waitFor(() => expect(hold.requests).toHaveLength(1));
    hold.fail('verification_code_too_many_requests', 'Too many requests. Please wait before trying again.');

    expect(await query.text.wait('Too many requests. Please wait before trying again.')).toBeInTheDocument();
    await codeSent();
  });
});

describe('when the phone number or the WhatsApp send is rejected', () => {
  it('leaves a field or global phone error behind when moving between the form and the WhatsApp phone screen', async () => {
    const { fapi } = await renderSignUp({ environment: phoneEnvironment() });
    const onForm = holdRequests('post', '/v1/client/sign_ups');

    await type('5555550123', await query.textbox.wait('Phone number'));
    await click(continueButton());
    await waitFor(() => expect(onForm.requests).toHaveLength(1));
    onForm.fail('form_identifier_exists', 'That phone number is taken. Please try another.', 'phone_number');
    await query.text.wait('That phone number is taken. Please try another.');
    await click(query.button(/WhatsApp/));

    expect(await query.heading.wait(/with WhatsApp/)).toBeInTheDocument();
    expect(query.text.maybe('That phone number is taken. Please try another.')).toBeNull();

    const rejected = holdRequests('post', '/v1/client/sign_ups');
    await click(continueButton());
    await waitFor(() => expect(rejected.requests).toHaveLength(1));
    rejected.fail('form_identifier_exists', 'That phone number is taken. Please try another.', 'phone_number');

    expect(await query.text.wait('That phone number is taken. Please try another.')).toBeInTheDocument();
    expect(query.heading(/with WhatsApp/)).toBeInTheDocument();
    expect(fapi.signUp.preparations).toEqual([]);
    await click(query.button('Use another method'));

    expect(await query.heading.wait('Create your account')).toBeInTheDocument();
    expect(query.text.maybe('That phone number is taken. Please try another.')).toBeNull();

    const limited = holdRequests('post', '/v1/client/sign_ups');
    await click(query.button(/WhatsApp/));
    await query.heading.wait(/with WhatsApp/);
    await click(continueButton());
    await waitFor(() => expect(limited.requests).toHaveLength(1));
    limited.fail('too_many_requests', 'Too many requests. Please try again later.');

    await waitFor(() => expect(query.alert()).toHaveTextContent('Too many requests. Please try again later.'));
    await click(query.button('Use another method'));

    expect(await query.heading.wait('Create your account')).toBeInTheDocument();
    await waitFor(() => expect(query.text.maybe('Too many requests. Please try again later.')).toBeNull());
  });

  it('replaces the WhatsApp phone screen with the blocked notice when the request is blocked', async () => {
    await renderSignUp({
      environment: phoneEnvironment(),
      signUp: { blocked: { trace_id: 'trace_123', title: 'Request blocked', description: 'Contact support.' } },
    });

    await click(await query.button.wait(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());

    expect(await query.heading.wait('Request blocked')).toBeInTheDocument();
    expect(query.text('Contact support.')).toBeInTheDocument();
    expect(query.heading.maybe(/with WhatsApp/)).toBeNull();
  });

  it('keeps the WhatsApp screen and its error after a failed send, then sends the code on retry', async () => {
    const { fapi } = await renderSignUp({
      environment: phoneEnvironment(),
      signUp: { whatsAppEnabled: false },
    });

    await click(await query.button.wait(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());

    expect(await query.text.wait("The 'whatsapp' channel is not available for this instance.")).toBeInTheDocument();
    expect(query.heading(/with WhatsApp/)).toBeInTheDocument();
    expect(fapi.client.sign_up).toMatchObject({ id: 'sua_1', phone_number: '+15555550123' });
    fapi.signUp.whatsAppEnabled = true;
    await click(continueButton());

    expect(await query.heading.wait('Verify your WhatsApp')).toBeInTheDocument();
    await codeSent();
    expect(fapi.signUp.preparations).toEqual(['phone_code:whatsapp']);
  });

  it('signs up over SMS from the form after a failed WhatsApp send left a sign-up', async () => {
    const { fapi } = await renderSignUp({
      environment: phoneEnvironment(),
      signUp: { whatsAppEnabled: false },
    });

    await click(await query.button.wait(/WhatsApp/));
    await type('5555550123', await query.textbox.wait('WhatsApp phone number'));
    await click(continueButton());
    await query.text.wait("The 'whatsapp' channel is not available for this instance.");
    await click(query.button('Use another method'));

    expect(await query.heading.wait('Create your account')).toBeInTheDocument();
    await clear(query.textbox('Phone number'));
    await type('5555550123', query.textbox('Phone number'));
    await click(continueButton());

    expect(await query.heading.wait('Verify your phone')).toBeInTheDocument();
    await codeSent();
    expect(fapi.signUp.preparations).toEqual(['phone_code:sms']);
  });
});
