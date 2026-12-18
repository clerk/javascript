import { waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { openDialog } from '../../../../__tests__/feature/dialog';
import { fapiUrl, holdRequests, serveFapi, worker } from '../../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiSession, fapiUser } from '../../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { click, press, query, type } from '../../../../__tests__/testing';
import { UserProfileMfaSection } from '../user-profile-mfa-section';
import { mfaEnvironment, renderMfa } from './mfa-feature-setup';

describe('User profile MFA interaction boundaries', () => {
  it('restores Add focus after cancelling the method picker', async () => {
    await renderMfa();
    const add = query.button('Add verification method');
    await click(add);
    expect(query.dialog('Add 2-step verification')).toHaveAccessibleDescription('Choose a verification method');
    await press.Escape();
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(add).toHaveFocus();
    await click(add);
    await click(query.button('Close'));
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(add).toHaveFocus();
  });

  it('retries failed authenticator preparation and preserves its manual secret and entered code', async () => {
    const fapi = await renderMfa();
    let requests = 0;
    worker.use(
      http.post(fapiUrl('/v1/me/totp'), () => {
        requests += 1;
        return requests === 1
          ? HttpResponse.json(
              { errors: [{ code: 'service_unavailable', message: 'Please try again.' }] },
              { status: 503 },
            )
          : undefined;
      }),
    );
    await click(query.button('Add verification method'));
    await click(query.button(/Authenticator app/));
    await waitFor(() => expect(query.alert()).toHaveTextContent('Please try again.'));
    const retry = query.button(/Authenticator app/);
    expect(retry).toBeEnabled();
    await click(retry);
    expect(await query.img.wait(/QR code/i)).toBeVisible();
    const code = query.textbox('Verification code');
    await waitFor(() => expect(code).toHaveFocus());
    await type('123', code);
    const form = code.closest('form');
    if (!form) {
      throw new Error('Verification form missing');
    }
    form.requestSubmit();
    expect(fapi.mfa.totpAttempts).toHaveLength(0);
    await click(query.button('Can’t scan? View setup key'));
    const secret = query.textbox('Setup key');
    const uri = query.textbox('Setup URI');
    expect(secret).toHaveAttribute('readonly');
    expect(uri).toHaveAttribute('readonly');
    const originalSecret = secret.getAttribute('value');
    await click(query.button('Scan QR code instead'));
    expect(query.img(/QR code/i)).toBeVisible();
    await click(query.button('Can’t scan? View setup key'));
    expect(query.textbox('Setup key')).toHaveAttribute('value', originalSecret);
    expect(query.textbox('Verification code')).toHaveValue('123');
    expect(fapi.mfa.totpCreations).toBe(1);
  });

  it('disables method choices and prevents duplicate authenticator preparation', async () => {
    await renderMfa();
    const held = holdRequests('post', '/v1/me/totp');
    await click(query.button('Add verification method'));
    await click(query.button(/Authenticator app/));
    await waitFor(() => expect(held.requests).toHaveLength(1));
    try {
      await waitFor(() => {
        expect(query.button(/Authenticator app/)).toHaveAttribute('aria-busy', 'true');
        expect(query.button(/Authenticator app/)).toBeDisabled();
        expect(query.button(/SMS verification/)).toBeDisabled();
      });
      await click(query.button(/Authenticator app/));
      expect(held.requests).toHaveLength(1);
    } finally {
      held.release();
    }
    expect(await query.img.wait(/QR code/i)).toBeVisible();
  });

  it('keeps the dialog open until authenticator preparation responds', async () => {
    const fapi = await renderMfa();
    const held = holdRequests('post', '/v1/me/totp');
    await click(query.button('Add verification method'));
    await click(query.button(/Authenticator app/));
    await waitFor(() => expect(held.requests).toHaveLength(1));
    const dialog = query.dialog();
    try {
      expect(within(dialog).queryByRole('button', { name: 'Close' })).toBeNull();
      await press.Escape();
      expect(dialog).toBeVisible();
    } finally {
      held.release();
    }
    expect(await query.img.wait(/QR code/i)).toBeVisible();
    expect(fapi.mfa.totpCreations).toBe(1);
  });

  it('shows backup codes when dismissed while authenticator verification is pending', async () => {
    const fapi = await renderMfa();
    await click(query.button('Add verification method'));
    await click(query.button(/Authenticator app/));
    const code = await query.textbox.wait('Verification code');
    const held = holdRequests('post', '/v1/me/totp/attempt_verification');
    await type('123456', code);
    await waitFor(() => expect(held.requests).toHaveLength(1));
    await press.Escape();
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    held.release();
    await waitFor(() => expect(query.text('CODE0001')).toBeVisible());
    expect(fapi.mfa.totpAttempts).toEqual(['123456']);
  });

  it('focuses SMS selection and new phone entry', async () => {
    await renderMfa();
    await openDialog(query.button('Add verification method'));
    await click(query.button(/SMS verification/));
    const selection = query.combobox(/Phone number/);
    await waitFor(() => expect(selection).toHaveFocus());
    await click(query.button('Add a new phone number'));
    await waitFor(() => expect(query.textbox('Phone')).toHaveFocus());
  });

  it('keeps the chosen phone after backing out of new phone entry', async () => {
    await renderMfa();
    await click(query.button('Add verification method'));
    await click(query.button(/SMS verification/));
    expect(query.combobox(/Phone number/)).toHaveTextContent('+1 (555) 555-0101');
    await click(query.button('Add a new phone number'));
    await click(await query.button.wait('Back'));
    await waitFor(() => expect(query.combobox(/Phone number/)).toHaveTextContent('+1 (555) 555-0101'));
  });

  it('keeps showing the chosen phone while it is being reserved', async () => {
    await renderMfa();
    await click(query.button('Add verification method'));
    await click(query.button(/SMS verification/));
    const held = holdRequests('get', '/v1/me');
    await click(query.button('Continue'));
    await waitFor(() => expect(held.requests).toHaveLength(1));
    try {
      expect(query.combobox(/Phone number/)).toHaveTextContent('+1 (555) 555-0101');
    } finally {
      held.release();
    }
    expect(await query.text.wait('CODE0001')).toBeVisible();
  });

  it('keeps focus on the code field while authenticator verification is pending', async () => {
    const fapi = await renderMfa();
    const held = holdRequests('post', '/v1/me/totp/attempt_verification');
    await click(query.button('Add verification method'));
    await click(query.button(/Authenticator app/));
    const code = await query.textbox.wait('Verification code');
    await type('123456', code);
    await waitFor(() => expect(held.requests).toHaveLength(1));
    try {
      await waitFor(() => expect(query.progressbar('Verifying code')).toBeVisible());
      expect(code).toHaveFocus();
    } finally {
      held.release();
    }
    await waitFor(() => expect(fapi.mfa.totpAttempts).toEqual(['123456']));
  });

  it('blocks duplicate authenticator verification through the native form while pending', async () => {
    const fapi = await renderMfa();
    const held = holdRequests('post', '/v1/me/totp/attempt_verification');
    await click(query.button('Add verification method'));
    await click(query.button(/Authenticator app/));
    const code = await query.textbox.wait('Verification code');
    await type('123456', code);
    await waitFor(() => expect(held.requests).toHaveLength(1));
    try {
      await waitFor(() => expect(query.progressbar('Verifying code')).toBeVisible());
      expect(query.button('Back')).toBeDisabled();
      const form = code.closest('form');
      if (!form) {
        throw new Error('Verification form missing');
      }
      form.requestSubmit();
      expect(held.requests).toHaveLength(1);
      expect(fapi.mfa.totpAttempts).toHaveLength(0);
    } finally {
      held.release();
    }
    await waitFor(() => expect(fapi.mfa.totpAttempts).toEqual(['123456']));
  });

  it('retries failed backup-code generation without exposing an empty save action', async () => {
    serveFapi({
      environment: mfaEnvironment(),
      client: fapiClient([
        fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1', totp_enabled: true, two_factor_enabled: true }) }),
      ]),
    });
    await renderWithClerk(<UserProfileMfaSection />);
    let requests = 0;
    worker.use(
      http.post(fapiUrl('/v1/me/backup_codes/'), () => {
        requests += 1;
        return requests === 1
          ? HttpResponse.json(
              { errors: [{ code: 'service_unavailable', message: 'Please try again.' }] },
              { status: 503 },
            )
          : undefined;
      }),
    );
    await click(query.button('Add verification method'));
    await click(query.button(/Backup codes/));
    await waitFor(() => expect(query.alert()).toHaveTextContent('Please try again.'));
    expect(query.button.maybe('Copy and close')).toBeNull();
    expect(query.button.maybe('Download')).toBeNull();
    const retry = query.button(/Backup codes/);
    expect(retry).toBeEnabled();
    const held = holdRequests('post', '/v1/me/backup_codes/');
    await click(retry);
    await waitFor(() => expect(held.requests).toHaveLength(1));
    try {
      expect(retry).toBeDisabled();
      expect(retry).toHaveAttribute('aria-busy', 'true');
      expect(query.list.maybe('Backup codes')).toBeNull();
      await click(retry);
      expect(held.requests).toHaveLength(1);
    } finally {
      held.release();
    }
    expect(await query.text.wait('CODE0100')).toBeVisible();
  });

  it('keeps the selected backup choice while the account refresh completes', async () => {
    await renderMfa(fapiUser({ id: 'user_1', totp_enabled: true, two_factor_enabled: true }));
    await click(query.button('Add verification method'));
    const held = holdRequests('get', '/v1/me');
    await click(query.button(/Backup codes/));
    await waitFor(() => expect(held.requests).toHaveLength(1));
    try {
      expect(within(query.dialog()).getByRole('button', { name: /Backup codes/ })).toHaveAttribute('aria-busy', 'true');
      expect(query.list.maybe('Backup codes')).toBeNull();
    } finally {
      held.release();
    }
    expect(await query.text.wait('CODE0100')).toBeVisible();
  });

  it('keeps issued codes available after copy fails and lets the user retry', async () => {
    await renderMfa();
    await click(query.button('Add verification method'));
    await click(query.button(/Authenticator app/));
    await type('123456', await query.textbox.wait('Verification code'));
    const codes = await query.list.wait('Backup codes');
    expect(within(codes).getByText('CODE0001')).toBeVisible();
    const write = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockRejectedValueOnce(new Error('Clipboard unavailable'))
      .mockResolvedValue();
    await click(query.button('Copy and close'));
    await waitFor(() => expect(query.alert()).toHaveTextContent('Something went wrong. Please try again.'));
    expect(query.text.maybe('Clipboard unavailable')).toBeNull();
    expect(within(codes).getByText('CODE0001')).toBeVisible();
    await click(query.button('Copy and close'));
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(write).toHaveBeenCalledTimes(2);
  });
});
