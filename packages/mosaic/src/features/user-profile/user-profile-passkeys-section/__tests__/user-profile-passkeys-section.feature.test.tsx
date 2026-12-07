import type { PasskeyJSON } from '@clerk/shared/types';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  demandReverificationOnce,
  type FakeFapiSeed,
  fapiUrl,
  holdRequests,
  serveFapi,
  worker,
} from '../../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEnterpriseAccount,
  fapiEnvironment,
  fapiPasskey,
  fapiSession,
  fapiUser,
} from '../../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { clear, click, press, query, type } from '../../../../__tests__/testing';
import { MosaicProvider } from '../../../../mosaic-provider';
import { UserProfileSecurityPanelView } from '../../user-profile-security-panel.view';
import { UserProfilePasskeysSection } from '../user-profile-passkeys-section';
import { useUserProfilePasskeysModel } from '../user-profile-passkeys-section.model';
import { UserProfilePasskeysSectionView } from '../user-profile-passkeys-section.view';

function ReadonlyPasskeys() {
  const model = useUserProfilePasskeysModel();
  return model.status === 'ready' ? (
    <UserProfilePasskeysSectionView
      registerTrigger={() => null}
      passkeys={model.passkeys}
    />
  ) : null;
}

function SecurityPanel() {
  return (
    <UserProfileSecurityPanelView>
      <UserProfilePasskeysSection />
    </UserProfileSecurityPanelView>
  );
}

function servePasskeys(passkeys: PasskeyJSON[] = [fapiPasskey({ id: 'pk_1' })], overrides: FakeFapiSeed = {}) {
  const environment = fapiEnvironment();
  environment.user_settings.attributes.passkey.enabled = true;
  return serveFapi({
    environment,
    client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1', passkeys }) })]),
    ...overrides,
  });
}

afterEach(() => {
  vi.useRealTimers();
});

function fakeAuthenticator() {
  vi.spyOn(navigator, 'webdriver', 'get').mockReturnValue(false);
  const credential = {
    id: 'credential_1',
    type: 'public-key',
    rawId: new Uint8Array([1, 2, 3]).buffer,
    authenticatorAttachment: 'platform',
    response: {
      clientDataJSON: new TextEncoder().encode('{}').buffer,
      attestationObject: new Uint8Array([4, 5, 6]).buffer,
      getTransports: () => ['internal'],
    },
  };
  return vi.spyOn(navigator.credentials, 'create').mockResolvedValue(credential);
}

describe('Seeing passkeys', () => {
  it('renders the readonly view contract when action callbacks are omitted', async () => {
    servePasskeys([fapiPasskey({ id: 'pk_1', name: 'Laptop' }), fapiPasskey({ id: 'pk_2', name: 'Phone' })]);
    await renderWithClerk(<ReadonlyPasskeys />);
    expect(query.group('Passkeys')).toBeVisible();
    expect(query.text('Laptop')).toBeVisible();
    expect(query.text('Phone')).toBeVisible();
    expect(query.button.maybe()).toBeNull();
  });

  it('localizes the passkey section, row actions, and dialogs', async () => {
    servePasskeys();
    await renderWithClerk(
      <MosaicProvider
        localization={{
          messages: {
            userProfile: {
              passkeys: {
                label: 'Clés d’accès',
                add: 'Ajouter',
                addLabel: 'Ajouter une clé',
                manage: 'Gérer {name}',
                rename: 'Renommer',
                renameTitle: 'Renommer la clé',
                renameDescription: 'Choisissez un nouveau nom.',
                nameLabel: 'Nom de la clé',
                save: 'Enregistrer',
                cancel: 'Annuler',
                removeAction: 'Supprimer la clé',
                removeTitle: 'Supprimer la clé',
                removeDescription: '{name} sera supprimée de ce compte.',
                remove: 'Supprimer',
              },
            },
          },
        }}
      >
        <UserProfilePasskeysSection />
      </MosaicProvider>,
    );

    expect(query.group('Clés d’accès')).toBeVisible();
    expect(query.button('Ajouter une clé')).toBeVisible();
    await click(query.button('Gérer Laptop'));
    await click(query.menuitem('Renommer'));
    const rename = query.dialog('Renommer la clé');
    expect(rename).toHaveTextContent('Choisissez un nouveau nom.');
    await waitFor(() => expect(within(rename).getByRole('textbox', { name: 'Nom de la clé' })).toBeVisible());
    expect(within(rename).getByRole('button', { name: 'Enregistrer' })).toBeVisible();
    await click(within(rename).getByRole('button', { name: 'Annuler' }));

    await click(query.button('Gérer Laptop'));
    await click(query.menuitem('Supprimer la clé'));
    const removal = query.alertdialog('Supprimer la clé');
    expect(removal).toHaveAccessibleDescription('Laptop sera supprimée de ce compte.');
    await waitFor(() => expect(within(removal).getByRole('button', { name: 'Supprimer' })).toBeVisible());
    expect(within(removal).getByRole('button', { name: 'Annuler' })).toBeVisible();
  });

  it.each([
    [-8, '8.9.2026'],
    [-3, 'Letzten Sonntag um 12:30'],
    [-1, 'Gestern um 12:30'],
    [0, 'Heute um 12:30'],
    [1, 'Morgen um 12:30'],
    [3, 'Samstag um 12:30'],
    [8, '24.9.2026'],
  ])('localizes passkey dates %i days from today', async (offset, lastUsed) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 8, 16, 12, 30));
    servePasskeys([
      fapiPasskey({
        id: 'pk_1',
        created_at: new Date(2026, 7, 20, 12, 30).getTime(),
        last_used_at: new Date(2026, 8, 16 + offset, 12, 30).getTime(),
      }),
    ]);
    await renderWithClerk(
      <MosaicProvider
        localization={{
          locale: 'de-DE',
          messages: {
            userProfile: {
              passkeys: {
                createdAt: 'Erstellt: {date}',
                lastUsedAt: 'Zuletzt verwendet: {date}',
                dates: {
                  sameDay: 'Heute um {time}',
                  lastDay: 'Gestern um {time}',
                  nextDay: 'Morgen um {time}',
                  previous6Days: 'Letzten {weekday} um {time}',
                  next6Days: '{weekday} um {time}',
                },
              },
            },
          },
        }}
      >
        <UserProfilePasskeysSection />
      </MosaicProvider>,
    );
    expect(query.text(/Created:|Erstellt:/)).toHaveTextContent(`Erstellt: 20.8.2026 · Zuletzt verwendet: ${lastUsed}`);
  });

  it('refreshes created and last-used dates after midnight without a user update', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date(2026, 8, 16, 23, 59, 30));
    servePasskeys([
      fapiPasskey({
        id: 'pk_1',
        created_at: new Date(2026, 8, 16, 12, 30).getTime(),
        last_used_at: new Date(2026, 8, 16, 14, 45).getTime(),
      }),
    ]);
    await renderWithClerk(<UserProfilePasskeysSection />);
    const details = query.text(/Created:/);
    expect(details).toHaveTextContent(/Created: Today at .+ · Last used: Today at/);

    await act(() => vi.advanceTimersByTimeAsync(60_000));

    expect(details).toHaveTextContent(/Created: Yesterday at .+ · Last used: Yesterday at/);
  });

  it('shows a fallback while Clerk loads and then shows existing passkeys', async () => {
    servePasskeys();
    const environment = holdRequests('get', '/v1/environment');
    const rendering = renderWithClerk(<UserProfilePasskeysSection fallback={<p>Loading passkeys</p>} />);
    expect(await query.text.wait('Loading passkeys')).toBeVisible();
    environment.release();
    await rendering;
    expect(query.text.maybe('Loading passkeys')).toBeNull();
    expect(query.text('Laptop')).toBeVisible();
  });

  it.each(['signed out', 'disabled', 'managed by enterprise'] as const)('hides the section when %s', async state => {
    const fapi = servePasskeys();
    if (state === 'signed out') {
      fapi.client = fapiClient();
    } else if (state === 'disabled') {
      fapi.environment.user_settings.attributes.passkey.enabled = false;
    } else {
      fapi.environment.user_settings.enterprise_sso.enabled = true;
      const session = fapi.client.sessions[0];
      if (session) {
        session.user.enterprise_accounts = [fapiEnterpriseAccount({ id: 'enterprise_1' })];
      }
    }
    await renderWithClerk(<UserProfilePasskeysSection />);
    expect(query.group.maybe('Passkeys')).toBeNull();
    expect(query.button.maybe('Add passkey')).toBeNull();
  });

  it("shows the new user's passkeys after switching sessions", async () => {
    servePasskeys([], {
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
    const { clerk } = await renderWithClerk(<UserProfilePasskeysSection />);
    expect(query.text('Alice laptop')).toBeVisible();
    await act(() => clerk.setActive({ session: 'sess_b' }));
    expect(await query.text.wait('Bob phone')).toBeVisible();
    expect(query.group.all('Passkeys')).toHaveLength(1);
    expect(query.text.maybe('Alice laptop')).toBeNull();
  });
});

describe('Adding a passkey', () => {
  it('holds Add pending, creates one credential, and displays the new passkey', async () => {
    const fapi = servePasskeys([]);
    const authenticator = fakeAuthenticator();
    await renderWithClerk(<UserProfilePasskeysSection />);
    expect(query.text('No passkeys added')).toBeVisible();
    const creation = holdRequests('post', '/v1/me/passkeys');
    const add = query.button('Add passkey');
    await click(add);
    await waitFor(() => expect(creation.requests).toHaveLength(1));
    expect(add).toHaveTextContent(/^Add$/);
    expect(add).toBeDisabled();
    expect(add).toHaveAttribute('aria-busy', 'true');
    await click(add);
    expect(creation.requests).toHaveLength(1);
    creation.release();
    expect(await query.text.wait('Chrome on macOS')).toBeVisible();
    expect(fapi.client.sessions[0]?.user.passkeys).toHaveLength(1);
    expect(authenticator).toHaveBeenCalledOnce();
    expect(add).toBeEnabled();
  });

  it('shows a creation error and allows a manual retry', async () => {
    const fapi = servePasskeys([]);
    fakeAuthenticator();
    await renderWithClerk(<UserProfilePasskeysSection />);
    const creation = holdRequests('post', '/v1/me/passkeys');
    await click(query.button('Add passkey'));
    await waitFor(() => expect(creation.requests).toHaveLength(1));
    creation.fail('form_param_invalid');
    await waitFor(() => expect(query.alert()).toHaveTextContent('form_param_invalid'));
    expect(query.dialog.maybe()).toBeNull();
    expect(creation.requests).toHaveLength(1);
    const retried = serveFapi(fapi);
    await click(query.button('Add passkey'));
    expect(await query.text.wait('Chrome on macOS')).toBeVisible();
    expect(retried.client.sessions[0]?.user.passkeys).toHaveLength(1);
    expect(query.alert.maybe()).toBeNull();
  });

  it('verifies the session before adding a passkey, then creates it', async () => {
    const fapi = servePasskeys([], { verification: { secrets: { password: 'hunter2' } } });
    const authenticator = fakeAuthenticator();
    await renderWithClerk(<UserProfilePasskeysSection />);
    demandReverificationOnce('/v1/me/passkeys');

    await click(query.button('Add passkey'));
    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
    await waitFor(() => expect(query.labeled('Password')).toHaveFocus());
    await type('hunter2');
    await press.Enter();

    expect(await query.text.wait('Chrome on macOS')).toBeVisible();
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.passkeys).toHaveLength(1);
    expect(authenticator).toHaveBeenCalledOnce();
  });

  it('lets the user cancel passkey verification quietly and add one again', async () => {
    const fapi = servePasskeys([], { verification: { secrets: { password: 'hunter2' } } });
    const authenticator = fakeAuthenticator();
    await renderWithClerk(<UserProfilePasskeysSection />);
    demandReverificationOnce('/v1/me/passkeys');

    await click(query.button('Add passkey'));
    await query.text.wait('Enter your current password to continue');
    await click(within(query.dialog()).getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.passkeys).toHaveLength(0);
    expect(authenticator).not.toHaveBeenCalled();
    expect(query.alert.maybe()).toBeNull();

    await click(query.button('Add passkey'));
    expect(await query.text.wait('Chrome on macOS')).toBeVisible();
  });

  it('uses the localized fallback when FAPI rejects creation without a message', async () => {
    servePasskeys([]);
    fakeAuthenticator();
    worker.use(
      http.post(fapiUrl('/v1/me/passkeys'), () =>
        HttpResponse.json(
          {
            errors: [{ code: 'unknown_passkey_failure', message: '', long_message: '' }],
          },
          { status: 400 },
        ),
      ),
    );
    await renderWithClerk(
      <MosaicProvider
        localization={{ messages: { userProfile: { passkeys: { saveError: 'Impossible de créer la clé.' } } } }}
      >
        <UserProfilePasskeysSection />
      </MosaicProvider>,
    );
    await click(query.button('Add passkey'));
    await waitFor(() => expect(query.alert()).toHaveTextContent('Impossible de créer la clé.'));
    const alert = query.alert();
    expect(alert).toHaveAttribute('data-open');
    await waitFor(() => expect(alert).toBeVisible());
    expect(query.button('Add passkey')).toBeEnabled();
  });

  it('shows an authenticator cancellation and allows another attempt', async () => {
    servePasskeys([]);
    fakeAuthenticator().mockRejectedValueOnce(new DOMException('Cancelled', 'NotAllowedError'));
    await renderWithClerk(<UserProfilePasskeysSection />);
    await click(query.button('Add passkey'));
    expect(await query.alert.wait()).toBeVisible();
    expect(query.text('No passkeys added')).toBeVisible();
    await click(query.button('Add passkey'));
    expect(await query.text.wait('Chrome on macOS')).toBeVisible();
  });
});

describe('Renaming a passkey', () => {
  it('validates a prefilled name, holds the dialog pending, and saves the raw name', async () => {
    const fapi = servePasskeys();
    await renderWithClerk(<UserProfilePasskeysSection />);
    await click(query.button('Manage Laptop'));
    await click(query.menuitem('Rename'));
    const dialog = query.dialog();
    const input = within(dialog).getByRole('textbox', { name: 'Passkey name' });
    const save = within(dialog).getByRole('button', { name: 'Save' });
    expect(input).toHaveValue('Laptop');
    await waitFor(() => expect(input).toHaveFocus());
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await clear(input);
    await type('A', input);
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await clear(input);
    await type(' Work laptop ', input);
    const rename = holdRequests('post', '/v1/me/passkeys/pk_1');
    await click(save);
    await waitFor(() => expect(rename.requests).toHaveLength(1));
    expect(input).toHaveAttribute('aria-disabled', 'true');
    expect(input).toHaveAttribute('readonly');
    expect(save).toHaveAttribute('aria-busy', 'true');
    await press.Escape();
    expect(dialog).toBeVisible();
    rename.release();
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(query.button('Manage Work laptop')).toBeVisible();
    expect(fapi.client.sessions[0]?.user.passkeys[0]?.name).toBe(' Work laptop ');
  });

  it('uses the localized API code and parameter for name errors without a server message', async () => {
    servePasskeys();
    worker.use(
      http.post(fapiUrl('/v1/me/passkeys/pk_1'), () =>
        HttpResponse.json(
          {
            errors: [{ code: 'form_param_invalid', message: '', meta: { param_name: 'name' } }],
          },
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
    await click(query.menuitem('Rename'));
    await type(' modifié', query.textbox('Passkey name'));
    await click(query.button('Save'));
    await waitFor(() => expect(query.text('Ce nom est invalide.')).toBeVisible());
    expect(query.textbox('Passkey name')).toHaveAttribute('aria-invalid', 'true');
    expect(query.textbox('Passkey name')).toHaveAccessibleDescription('Ce nom est invalide.');
    expect(query.textbox('Passkey name')).toHaveValue('Laptop modifié');
  });

  it('preserves the draft after an API failure and retries with the edited name', async () => {
    const fapi = servePasskeys();
    await renderWithClerk(<UserProfilePasskeysSection />);
    await click(query.button('Manage Laptop'));
    await click(query.menuitem('Rename'));
    const input = query.textbox('Passkey name');
    await clear(input);
    await type('Work laptop', input);
    const rename = holdRequests('post', '/v1/me/passkeys/pk_1');
    await click(query.button('Save'));
    await waitFor(() => expect(rename.requests).toHaveLength(1));
    rename.fail();
    await waitFor(() => expect(query.alert()).toHaveTextContent('form_param_invalid'));
    expect(input).toHaveValue('Work laptop');
    await type(' updated', input);
    const retried = serveFapi(fapi);
    await click(query.button('Save'));
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(query.text('Work laptop updated')).toBeVisible();
    expect(retried.client.sessions[0]?.user.passkeys[0]?.name).toBe('Work laptop updated');
  });
});

describe('Removing a passkey', () => {
  it('confirms the literal name and cancels without a mutation', async () => {
    const fapi = servePasskeys([fapiPasskey({ id: 'pk_1', name: '$& laptop' })]);
    await renderWithClerk(<UserProfilePasskeysSection />);
    const trigger = query.button('Manage $& laptop');
    await click(trigger);
    await click(query.menuitem('Remove passkey'));
    expect(query.alertdialog()).toHaveAccessibleDescription('$& laptop will be removed from this account.');
    await click(query.button('Cancel'));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.passkeys).toHaveLength(1);
    await click(trigger);
    await click(query.menuitem('Remove passkey'));
    await click(query.button('Remove'));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.passkeys).toHaveLength(0);
  });

  it.each([
    ['Laptop', 'Phone'],
    ['Phone', 'Laptop'],
  ])('removes %s and keeps %s', async (removed, remaining) => {
    const fapi = servePasskeys([
      fapiPasskey({ id: 'pk_1', name: 'Laptop' }),
      fapiPasskey({ id: 'pk_2', name: 'Phone' }),
    ]);
    await renderWithClerk(<UserProfilePasskeysSection />);
    await click(screen.getByRole('button', { name: `Manage ${removed}` }));
    await click(query.menuitem('Remove passkey'));
    await click(query.button('Remove'));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.passkeys.map(passkey => passkey.name)).toEqual([remaining]);
  });

  it('holds the final removal pending until it succeeds', async () => {
    const fapi = servePasskeys();
    await renderWithClerk(<UserProfilePasskeysSection />);
    const removal = holdRequests('post', '/v1/me/passkeys/pk_1');
    await click(query.button('Manage Laptop'));
    await click(query.menuitem('Remove passkey'));
    await click(query.button('Remove'));
    await waitFor(() => expect(removal.requests).toHaveLength(1));
    expect(query.button('Remove')).toHaveAttribute('aria-busy', 'true');
    await press.Escape();
    expect(query.alertdialog()).not.toHaveAttribute('data-closed');
    removal.release();
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(query.text('No passkeys added')).toBeVisible();
    expect(fapi.client.sessions[0]?.user.passkeys).toEqual([]);
  });

  it('verifies the session when removal demands it, then removes the passkey', async () => {
    const fapi = servePasskeys([fapiPasskey({ id: 'pk_1' })], { verification: { secrets: { password: 'hunter2' } } });
    await renderWithClerk(<UserProfilePasskeysSection />);
    demandReverificationOnce('/v1/me/passkeys/pk_1');
    await click(query.button('Manage Laptop'));
    await click(query.menuitem('Remove passkey'));
    await click(query.button('Remove'));

    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
    await type('hunter2\n', query.labeled('Password'));

    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.passkeys).toHaveLength(0);
  });
});

describe('Satellite passkeys', () => {
  it('keeps an empty section visible without Add', async () => {
    servePasskeys([]);
    const view = await renderWithClerk(<SecurityPanel />);
    vi.spyOn(view.clerk, 'isSatellite', 'get').mockReturnValue(true);
    view.rerender(<SecurityPanel />);
    expect(query.group('Passkeys')).toBeVisible();
    expect(query.text('No passkeys added')).toBeVisible();
    expect(query.button.maybe('Add passkey')).toBeNull();
  });

  it('removes the final passkey without Add', async () => {
    const fapi = servePasskeys();
    const view = await renderWithClerk(<SecurityPanel />);
    vi.spyOn(view.clerk, 'isSatellite', 'get').mockReturnValue(true);
    view.rerender(<SecurityPanel />);
    const removal = holdRequests('post', '/v1/me/passkeys/pk_1');
    await click(query.button('Manage Laptop'));
    await click(query.menuitem('Remove passkey'));
    await click(query.button('Remove'));
    await waitFor(() => expect(removal.requests).toHaveLength(1));
    expect(query.button('Remove')).toHaveAttribute('aria-busy', 'true');
    removal.release();
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(query.text('No passkeys added')).toBeVisible();
    expect(query.button.maybe('Add passkey')).toBeNull();
    expect(fapi.client.sessions[0]?.user.passkeys).toEqual([]);
  });
});

describe('Passkey reverification', () => {
  it.todo('completes reverification before creating, renaming, or removing a passkey');
  it.todo('cancels reverification without changing passkeys and permits retry');
});
