import { act, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { openDialog } from '../../../../__tests__/feature/dialog';
import { holdRequests, serveFapi } from '../../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiEnvironment, fapiPasskey, fapiSession, fapiUser } from '../../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { clear, click, press, query, type } from '../../../../__tests__/testing';
import { MosaicProvider } from '../../../../mosaic-provider';
import { UserProfilePasskeysSection } from '../user-profile-passkeys-section';

afterEach(() => {
  vi.useRealTimers();
});

function accounts() {
  vi.spyOn(navigator, 'webdriver', 'get').mockReturnValue(false);
  const environment = fapiEnvironment();
  environment.user_settings.attributes.passkey.enabled = true;
  return serveFapi({
    environment,
    client: fapiClient([
      fapiSession({
        id: 'sess_a',
        user: fapiUser({ id: 'user_a', passkeys: [fapiPasskey({ id: 'pk_a', name: 'Alice laptop' })] }),
      }),
      fapiSession({
        id: 'sess_b',
        user: fapiUser({ id: 'user_b', passkeys: [fapiPasskey({ id: 'pk_b', name: 'Bob phone' })] }),
      }),
    ]),
  });
}

async function openRename() {
  await click(query.button('Manage Alice laptop'));
  const dialog = await openDialog(query.menuitem('Rename'));
  return { input: within(dialog).getByRole('textbox', { name: 'Passkey name' }) };
}

describe('Passkey interactions across resource changes', () => {
  it('refreshes the saved name when the same row is renamed twice', async () => {
    accounts();
    await renderWithClerk(<UserProfilePasskeysSection />);
    const { input } = await openRename();
    await clear(input);
    await type('Alice work laptop', input);
    await click(query.button('Save'));
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    await click(query.button('Manage Alice work laptop'));
    await click(query.menuitem('Rename'));
    expect(query.textbox('Passkey name')).toHaveValue('Alice work laptop');
    expect(query.button('Save')).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps focus on the name field while saving', async () => {
    accounts();
    await renderWithClerk(<UserProfilePasskeysSection />);
    const { input } = await openRename();
    await type(' edited', input);
    const held = holdRequests('post', '/v1/me/passkeys/pk_a');
    await press.Enter();
    await waitFor(() => expect(held.requests).toHaveLength(1));
    expect(input).toHaveFocus();
    held.release();
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    await waitFor(() => expect(query.text('Alice laptop edited')).toBeVisible());
  });

  it('drops a held rename failure after switching users', async () => {
    accounts();
    const { clerk } = await renderWithClerk(<UserProfilePasskeysSection />);
    const { input } = await openRename();
    await type(' edited', input);
    const held = holdRequests('post', '/v1/me/passkeys/pk_a');
    await click(query.button('Save'));
    await waitFor(() => expect(held.requests).toHaveLength(1));
    await act(() => clerk.setActive({ session: 'sess_b' }));
    held.fail('form_param_invalid', 'Alice delayed rename error');
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(query.text('Bob phone')).toBeVisible();
    expect(query.alert.maybe()).toBeNull();
  });

  it('reports a removed stale row through the localized model error', async () => {
    const fapi = accounts();
    await renderWithClerk(
      <MosaicProvider localization={{ messages: { errors: { resource_not_found: 'Cette clé a été supprimée.' } } }}>
        <UserProfilePasskeysSection />
      </MosaicProvider>,
    );
    const { input } = await openRename();
    fapi.client.sessions = fapi.client.sessions.map(session =>
      session.id === 'sess_a' ? { ...session, user: { ...session.user, passkeys: [] } } : session,
    );
    await type(' edited', input);
    await click(query.button('Save'));
    await waitFor(() => expect(query.alert()).toHaveTextContent('Cette clé a été supprimée.'));
    expect(input).toHaveValue('Alice laptop edited');
  });

  it('deduplicates removal keyboard actions while the request is held', async () => {
    accounts();
    await renderWithClerk(<UserProfilePasskeysSection />);
    await click(query.button('Manage Alice laptop'));
    await click(query.menuitem('Remove passkey'));
    const held = holdRequests('post', '/v1/me/passkeys/pk_a');
    const remove = query.button('Remove');
    await click(remove);
    await waitFor(() => expect(held.requests).toHaveLength(1));
    await press.Enter();
    await press.Enter();
    await press.Escape();
    expect(held.requests).toHaveLength(1);
    expect(query.alertdialog()).toBeVisible();
    held.release();
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(query.text('No passkeys added')).toBeVisible();
  });
});
