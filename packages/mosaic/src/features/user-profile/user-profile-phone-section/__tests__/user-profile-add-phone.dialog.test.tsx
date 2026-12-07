import { screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, paste, press, query, render, type } from '../../../../__tests__/testing';
import { MosaicProvider } from '../../../../mosaic-provider';
import type { UserProfileAddPhoneDialogProps } from '../user-profile-add-phone.dialog';
import { UserProfileAddPhoneDialog } from '../user-profile-add-phone.dialog';

async function renderView(overrides: Partial<UserProfileAddPhoneDialogProps> = {}) {
  const props: UserProfileAddPhoneDialogProps = {
    open: true,
    onOpenChange: vi.fn(),
    step: 'phone',
    phoneNumber: '+18018888181',
    onPhoneNumberChange: vi.fn(),
    code: '',
    onCodeChange: vi.fn(),
    onSubmit: vi.fn(),
    onResend: vi.fn(),
    ...overrides,
  };
  return {
    props,
    ...(await render(
      <MosaicProvider>
        <UserProfileAddPhoneDialog {...props} />
      </MosaicProvider>,
    )),
  };
}

function VerificationExample({ onSubmit }: Pick<UserProfileAddPhoneDialogProps, 'onSubmit'>) {
  const [code, setCode] = useState('');

  return (
    <MosaicProvider>
      <UserProfileAddPhoneDialog
        open
        onOpenChange={() => undefined}
        step='verify'
        phoneNumber='+18018888181'
        onPhoneNumberChange={() => undefined}
        code={code}
        onCodeChange={setCode}
        onSubmit={onSubmit}
        onResend={() => undefined}
      />
    </MosaicProvider>
  );
}

describe('UserProfileAddPhoneDialog', () => {
  it.each(['typing', 'pasting'] as const)('automatically submits a complete code after %s', async method => {
    const onSubmit = vi.fn();
    await render(<VerificationExample onSubmit={onSubmit} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close', exact: true })).toHaveFocus());
    await click(query.textbox('Verification code'));

    if (method === 'typing') {
      await type('12345');
      expect(onSubmit).not.toHaveBeenCalled();
      await press('6');
    } else {
      await paste('123456');
    }

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('123456');
  });

  it('focuses the phone field and submits through the form or Send code', async () => {
    const { props } = await renderView();

    expect(query.dialog('Add phone number')).toBeInTheDocument();
    const phone = query.textbox('Phone');
    await waitFor(() => expect(phone).toHaveFocus());
    const phoneForm = phone.closest('form');
    if (!phoneForm) {
      throw new Error('Phone form missing');
    }
    phoneForm.requestSubmit();
    expect(props.onSubmit).toHaveBeenCalledOnce();

    await click(query.button('Send code'));

    expect(props.onSubmit).toHaveBeenCalledTimes(2);
  });

  it('moves to verification inside the same dialog and submits the code', async () => {
    const { props, rerender } = await renderView();
    const dialog = query.dialog();

    await rerender(
      <MosaicProvider>
        <UserProfileAddPhoneDialog
          {...props}
          step='verify'
          code='123456'
        />
      </MosaicProvider>,
    );

    expect(query.dialog('Verify your phone number')).toBe(dialog);
    expect(query.text('Enter the code sent to +1 (801) 888-8181')).toBeInTheDocument();
    expect(query.textbox.maybe('Phone')).toBeNull();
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

  it('holds Send code while the phone number is empty', async () => {
    const { props } = await renderView({ phoneNumber: '' });
    expect(query.button('Send code')).toBeDisabled();
    query.textbox('Phone').closest('form')?.requestSubmit();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('holds Verify until the code is complete', async () => {
    const { props } = await renderView({ step: 'verify', code: '123' });
    expect(screen.getByRole('button', { name: 'Verify', exact: true })).toBeDisabled();
    query.textbox('Verification code').closest('form')?.requestSubmit();
    expect(props.onSubmit).not.toHaveBeenCalled();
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

  it.each(['phone', 'verify'] as const)('associates a %s error with its input', async step => {
    await renderView({ step, errorMessage: 'Please try again.' });

    const field = query.textbox(step === 'phone' ? 'Phone' : 'Verification code');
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
        <UserProfileAddPhoneDialog
          {...props}
          resendSeconds={0}
        />
      </MosaicProvider>,
    );
    await click(query.button('Resend'));
    expect(props.onResend).toHaveBeenCalledOnce();

    await rerender(
      <MosaicProvider>
        <UserProfileAddPhoneDialog
          {...props}
          resendSeconds={0}
          isResending
        />
      </MosaicProvider>,
    );
    expect(query.button('Sending a new code…')).toBeDisabled();
  });
});
