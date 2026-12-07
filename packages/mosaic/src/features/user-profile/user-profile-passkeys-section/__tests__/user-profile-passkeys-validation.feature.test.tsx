import { waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { openDialog } from '../../../../__tests__/feature/dialog';
import { fapiUrl, serveFapi, worker } from '../../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiEnvironment, fapiPasskey, fapiSession, fapiUser } from '../../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { clear, click, press, query, type } from '../../../../__tests__/testing';
import { MosaicProvider } from '../../../../mosaic-provider';
import { UserProfilePasskeysSection } from '../user-profile-passkeys-section';

function servePasskeys() {
  const environment = fapiEnvironment();
  environment.user_settings.attributes.passkey.enabled = true;
  return serveFapi({
    environment,
    client: fapiClient([
      fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1', passkeys: [fapiPasskey({ id: 'pk_1' })] }) }),
    ]),
  });
}

describe('Validating a passkey name', () => {
  it('uses the localized Form fallback for an unknown rename failure and preserves the draft', async () => {
    servePasskeys();
    const { clerk } = await renderWithClerk(
      <MosaicProvider localization={{ messages: { form: { error: 'Impossible de sauvegarder.' } } }}>
        <UserProfilePasskeysSection />
      </MosaicProvider>,
    );
    const passkey = clerk.user?.passkeys[0];
    if (!passkey) {
      throw new Error('Expected the signed-in passkey');
    }
    vi.spyOn(passkey, 'update').mockRejectedValue(new Error('Private native failure'));
    await click(query.button('Manage Laptop'));
    const dialog = await openDialog(query.menuitem('Rename'));
    const input = within(dialog).getByRole('textbox', { name: 'Passkey name' });
    await type(' renamed', input);
    await click(query.button('Save'));
    await waitFor(() => expect(query.alert()).toHaveTextContent('Impossible de sauvegarder.'));
    expect(query.text.maybe('Private native failure')).toBeNull();
    expect(input).toHaveValue('Laptop renamed');
    expect(query.dialog()).toBeVisible();
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('marks localized server name errors on the field and clears them when the draft changes', async () => {
    servePasskeys();
    worker.use(
      http.post(fapiUrl('/v1/me/passkeys/pk_1'), () =>
        HttpResponse.json(
          { errors: [{ code: 'form_param_invalid', message: '', meta: { param_name: 'name' } }] },
          { status: 400 },
        ),
      ),
    );
    await renderWithClerk(
      <MosaicProvider localization={{ messages: { errors: { form_param_invalid__name: 'Ce nom est invalide.' } } }}>
        <UserProfilePasskeysSection />
      </MosaicProvider>,
    );
    await click(query.button('Manage Laptop'));
    const dialog = await openDialog(query.menuitem('Rename'));
    const input = within(dialog).getByRole('textbox', { name: 'Passkey name' });
    await type(' modifié', input);
    await click(query.button('Save'));
    await waitFor(() => expect(query.text('Ce nom est invalide.')).toBeVisible());
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Ce nom est invalide.');
    expect(input).toHaveValue('Laptop modifié');
    await type(' encore', input);
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(query.text.maybe('Ce nom est invalide.')).toBeNull());
  });

  it('rejects names over 256 UTF-8 bytes before submission and saves a name at the limit', async () => {
    const fapi = servePasskeys();
    let requests = 0;
    worker.use(
      http.post(fapiUrl('/v1/me/passkeys/pk_1'), () => {
        requests += 1;
      }),
    );
    await renderWithClerk(<UserProfilePasskeysSection />);
    await click(query.button('Manage Laptop'));
    const dialog = await openDialog(query.menuitem('Rename'));
    const input = within(dialog).getByRole('textbox', { name: 'Passkey name' });
    const save = query.button('Save');
    await clear(input);
    await type(`${'😀'.repeat(64)}a`, input);
    await press.Tab();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await click(save);
    expect(requests).toBe(0);
    await clear(input);
    await type('😀'.repeat(64), input);
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
    await click(save);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(requests).toBe(1);
    expect(fapi.client.sessions[0]?.user.passkeys[0]?.name).toBe('😀'.repeat(64));
  });
});
