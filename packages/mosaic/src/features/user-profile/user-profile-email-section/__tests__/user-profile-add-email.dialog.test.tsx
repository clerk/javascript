import { screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, paste, press, query, render, type } from '../../../../__tests__/testing';
import { MosaicProvider } from '../../../../mosaic-provider';
import type { ReverificationController } from '../../../reverification';
import type { UserProfileAddEmailDialogProps } from '../user-profile-add-email.dialog';
import { UserProfileAddEmailDialog } from '../user-profile-add-email.dialog';

const idleReverification = { status: 'idle', visible: false } satisfies ReverificationController;

async function renderView(overrides: Partial<UserProfileAddEmailDialogProps> = {}) {
  const props: UserProfileAddEmailDialogProps = {
    open: true,
    onOpenChange: vi.fn(),
    step: 'email',
    reverification: idleReverification,
    emailAddress: 'person@example.com',
    onEmailAddressChange: vi.fn(),
    code: '',
    onCodeChange: vi.fn(),
    onSubmit: vi.fn(),
    onResend: vi.fn(),
    onConnect: vi.fn(),
    ...overrides,
  };
  return {
    props,
    ...(await render(
      <MosaicProvider>
        <UserProfileAddEmailDialog {...props} />
      </MosaicProvider>,
    )),
  };
}

function VerificationExample({ onSubmit }: Pick<UserProfileAddEmailDialogProps, 'onSubmit'>) {
  const [code, setCode] = useState('');

  return (
    <MosaicProvider>
      <UserProfileAddEmailDialog
        open
        onOpenChange={() => undefined}
        step='verify'
        reverification={idleReverification}
        emailAddress='person@example.com'
        onEmailAddressChange={() => undefined}
        code={code}
        onCodeChange={setCode}
        onSubmit={onSubmit}
        onResend={() => undefined}
        onConnect={() => undefined}
      />
    </MosaicProvider>
  );
}

describe('UserProfileAddEmailDialog', () => {
  it('submits a malformed address instead of stopping on native validation', async () => {
    const { props } = await renderView({ emailAddress: 'invalid-address' });
    await click(query.button('Continue'));
    expect(props.onSubmit).toHaveBeenCalledOnce();
  });

  it.each(['typing', 'pasting'] as const)('automatically submits a complete code after %s', async method => {
    const onSubmit = vi.fn();
    await render(<VerificationExample onSubmit={onSubmit} />);
    await waitFor(() => expect(query.textbox('Verification code')).toHaveFocus());

    if (method === 'typing') {
      await type('12345');
      expect(onSubmit).not.toHaveBeenCalled();
      await press('6');
    } else {
      await paste('123456');
    }

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('123456');
  });

  it('focuses the email field and submits through the form or Continue', async () => {
    const { props } = await renderView();

    expect(query.dialog('Add email')).toBeInTheDocument();
    const email = query.textbox('Email');
    await waitFor(() => expect(email).toHaveFocus());
    const emailForm = email.closest('form');
    if (!emailForm) {
      throw new Error('Email form missing');
    }
    emailForm.requestSubmit();
    expect(props.onSubmit).toHaveBeenCalledOnce();

    await click(query.button('Continue'));

    expect(props.onSubmit).toHaveBeenCalledTimes(2);
  });

  it('moves to verification inside the same dialog and submits the code', async () => {
    const { props, rerender } = await renderView();
    const dialog = query.dialog();

    await rerender(
      <MosaicProvider>
        <UserProfileAddEmailDialog
          {...props}
          step='verify'
          code='123456'
        />
      </MosaicProvider>,
    );

    expect(query.dialog('Verify your email')).toBe(dialog);
    expect(query.text('Enter the code sent to person@example.com')).toBeInTheDocument();
    expect(query.textbox.maybe('Email')).toBeNull();
    const firstSlot = query.textbox('Verification code');
    const verifyForm = firstSlot.closest('form');
    if (!verifyForm) {
      throw new Error('Verification form missing');
    }
    verifyForm.requestSubmit();
    expect(props.onSubmit).toHaveBeenCalledOnce();

    await click(screen.getByRole('button', { name: 'Verify', exact: true }));

    expect(props.onSubmit).toHaveBeenCalledTimes(2);
    await click(query.button('Cancel'));
    expect(props.onOpenChange).toHaveBeenCalledWith(false, expect.anything());
    expect(props.onSubmit).toHaveBeenCalledTimes(2);
  });

  it('blocks submission and resend while verification is pending', async () => {
    const { props } = await renderView({ step: 'verify', code: '123456', isPending: true });

    for (const slot of query.textbox.all()) {
      expect(slot).toHaveAttribute('aria-disabled', 'true');
      expect(slot).toHaveAttribute('readonly');
    }
    const verify = screen.getByRole('button', { name: 'Verify', exact: true });
    expect(verify).toHaveAttribute('aria-busy', 'true');
    await click(verify);
    await click(query.button('Resend'));

    expect(props.onSubmit).not.toHaveBeenCalled();
    expect(props.onResend).not.toHaveBeenCalled();
  });

  it.each(['email', 'verify'] as const)('associates a %s error with its input', async step => {
    await renderView({ step, errorMessage: 'Please try again.' });

    const field = query.textbox(step === 'email' ? 'Email' : 'Verification code');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    const describedControl = step === 'verify' ? query.group('Verification code') : field;
    expect(describedControl).toHaveAccessibleDescription(
      step === 'verify' ? 'Please try again. Didn’t receive a code? Resend' : 'Please try again.',
    );
  });

  it('allows resending only after the countdown and the current request finish', async () => {
    const { props, rerender } = await renderView({ step: 'verify', resendSeconds: 12 });
    await click(query.button('Resend (12)'));
    expect(props.onResend).not.toHaveBeenCalled();

    await rerender(
      <MosaicProvider>
        <UserProfileAddEmailDialog
          {...props}
          resendSeconds={0}
        />
      </MosaicProvider>,
    );
    await click(query.button('Resend'));
    expect(props.onResend).toHaveBeenCalledOnce();

    await rerender(
      <MosaicProvider>
        <UserProfileAddEmailDialog
          {...props}
          resendSeconds={0}
          isResending
        />
      </MosaicProvider>,
    );
    expect(query.button('Sending code…')).toBeDisabled();
  });

  it('asks the user to open the link, and lets them send a new one after the countdown', async () => {
    const { props, rerender } = await renderView({ step: 'link', resendSeconds: 60, errorMessage: 'Link expired' });
    const dialog = query.dialog('Verify your email');
    expect(dialog).toHaveTextContent('Open the link we sent to person@example.com');
    expect(dialog).toHaveTextContent('Link expired');
    expect(query.textbox.maybe('Verification code')).toBeNull();
    await click(query.button('Didn’t receive a link? Resend (60)'));
    expect(props.onResend).not.toHaveBeenCalled();

    await rerender(
      <MosaicProvider>
        <UserProfileAddEmailDialog
          {...props}
          resendSeconds={0}
        />
      </MosaicProvider>,
    );
    await click(query.button('Didn’t receive a link? Resend'));
    expect(props.onResend).toHaveBeenCalledOnce();

    await click(query.button('Cancel'));
    expect(props.onOpenChange).toHaveBeenCalledWith(false, expect.anything());
  });

  it('asks the user to connect with the SSO provider for their email domain', async () => {
    const { props } = await renderView({
      step: 'sso',
      emailAddress: 'person@acme.co',
      errorMessage: 'Unable to connect. Try again.',
    });

    expect(query.dialog('Verify your email')).toHaveAccessibleDescription('Connect below to verify person@acme.co');
    expect(query.text('acme.co')).toBeInTheDocument();
    expect(query.text('Enterprise SSO')).toBeInTheDocument();
    expect(query.alert()).toHaveTextContent('Unable to connect. Try again.');

    await click(query.button('Connect'));
    expect(props.onConnect).toHaveBeenCalledOnce();
    await click(query.button('Cancel'));
    expect(props.onOpenChange).toHaveBeenCalledWith(false, expect.anything());
  });

  it('disables Continue when the email cannot be submitted', async () => {
    await renderView({ canSubmitEmail: false });
    expect(query.button('Continue')).toBeDisabled();
  });

  it('disables Verify when the code cannot be submitted', async () => {
    await renderView({ step: 'verify', canSubmitCode: false });
    expect(screen.getByRole('button', { name: 'Verify', exact: true })).toBeDisabled();
  });
});
