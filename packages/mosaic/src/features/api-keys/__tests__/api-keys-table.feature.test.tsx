import type { ApiKeyJSON } from '@clerk/shared/types';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../../../__tests__/async';
import { openDialog } from '../../../__tests__/feature/dialog';
import { type FakeFapiSeed, fapiUrl, holdRequests, serveFapi, worker } from '../../../__tests__/feature/fake-fapi';
import {
  fapiApiKey,
  fapiClient,
  fapiEmailAddress,
  fapiEnvironment,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { clear, click, press, query, type } from '../../../__tests__/testing';
import { MosaicProvider } from '../../../mosaic-provider';
import type { APIKeysTableProps } from '../api-keys-table';
import { APIKeysTable } from '../api-keys-table';

const DAY = 24 * 60 * 60 * 1000;

const acme = fapiOrganization({ id: 'org_1', name: 'Acme' });

const alice = fapiUser({
  id: 'user_1',
  first_name: 'Alice',
  email_addresses: [fapiEmailAddress({ id: 'idn_alice', email_address: 'alice@example.com' })],
  organization_memberships: [fapiMembership(acme)],
});

const userKey = (id: string, name: string, overrides: Partial<ApiKeyJSON> = {}) =>
  fapiApiKey({ id, name, subject: alice.id, created_at: Date.UTC(2026, 0, 5, 12), ...overrides });

const webApp = userKey('ak_1234567890FKWO', 'Web app', { expiration: Date.UTC(2027, 11, 31, 12) });
const ciPipeline = userKey('ak_2', 'CI pipeline', { last_used_at: Date.now() - 2 * 60_000 });

const manyKeys = Array.from({ length: 11 }, (_, index) => userKey(`ak_${index + 1}`, `Key ${index + 1}`));

function signedIn(apiKeys: ApiKeyJSON[] = [webApp, ciPipeline], overrides: FakeFapiSeed = {}): FakeFapiSeed {
  return {
    environment: fapiEnvironment({ api_keys_settings: { user_api_keys_enabled: true, orgs_api_keys_enabled: true } }),
    client: fapiClient([fapiSession({ id: 'sess_1', user: alice, last_active_organization_id: acme.id })]),
    apiKeys,
    ...overrides,
  };
}

async function renderTable(seed: FakeFapiSeed = signedIn(), props: Partial<APIKeysTableProps> = {}) {
  const fapi = serveFapi(seed);
  const view = await renderWithClerk(
    <APIKeysTable
      subject={alice.id}
      {...props}
    />,
  );
  return { ...view, fapi };
}

const table = () => query.table('API Keys');
async function loadedTable(lookup = table) {
  await query.text.wait('API keys loaded');
  return waitFor(lookup);
}

async function expectFallback(seed: FakeFapiSeed, props: Partial<APIKeysTableProps> = {}) {
  await renderTable(seed, { fallback: <p>Unavailable</p>, ...props });

  expect(await query.text.wait('Unavailable')).toBeVisible();
  expect(query.table.maybe('API Keys')).toBeNull();
  expect(query.button.maybe('Create API key')).toBeNull();
}

async function openCreate() {
  await loadedTable();
  return openDialog(query.button('Create API key'), {
    name: 'Add new API key',
  });
}

async function fillCreate(dialog: HTMLElement, name: string, expiration: string) {
  await type(name, within(dialog).getByRole('textbox', { name: 'Secret key name' }));
  await click(within(dialog).getByRole('combobox', { name: /^Expiration/ }));
  await click(await query.option.wait(expiration));
}

async function createKey(name: string) {
  const dialog = await openCreate();
  await fillCreate(dialog, name, 'Never');
  await click(within(dialog).getByRole('button', { name: 'Add API Key' }));
  await click(await within(dialog).findByRole('button', { name: 'Copy and close' }));
  await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
}

async function startRevoke(name: string) {
  await click(await screen.findByRole('button', { name: `Manage ${name}` }));
  return openDialog(query.menuitem('Revoke key'), {
    role: 'alertdialog',
    name: `Revoke ${name}?`,
  });
}

async function openRevoke(name: string) {
  const dialog = await startRevoke(name);
  await type(name, within(dialog).getByRole('textbox'));
  return dialog;
}

function failRevokeOnce(id: string) {
  worker.use(
    http.post(
      fapiUrl(`/api_keys/${id}/revoke`),
      () =>
        HttpResponse.json(
          {
            errors: [
              {
                code: 'api_key_revoke_failed',
                message: 'api_key_revoke_failed',
                long_message: 'api_key_revoke_failed',
              },
            ],
          },
          { status: 400 },
        ),
      { once: true },
    ),
  );
}

describe('APIKeysTable', () => {
  describe('listing keys', () => {
    it("shows the user's own keys, not the active organization's", async () => {
      await renderTable(
        signedIn([webApp, ciPipeline, fapiApiKey({ id: 'ak_org', name: 'Org key', subject: acme.id })]),
      );

      expect(await within(await loadedTable()).findByText('Web app')).toBeVisible();
      expect(within(table()).getByText('CI pipeline')).toBeVisible();
      expect(within(table()).queryByText('Org key')).toBeNull();
    });

    it('describes when each key was created, last used, and expires', async () => {
      await renderTable();

      await within(await loadedTable()).findByText('Web app');
      expect(within(table()).getAllByRole('cell', { name: 'Jan 5, 2026' })).toHaveLength(2);
      expect(within(table()).getByText('Expires Dec 31, 2027')).toBeVisible();
      expect(within(table()).getByText('Never expires')).toBeVisible();
      expect(within(table()).getByRole('cell', { name: '2 minutes ago' })).toBeVisible();
      expect(within(table()).getByRole('cell', { name: '-' })).toBeVisible();
      expect(within(table()).getByText('ak_...FKWO', { exact: false })).toBeVisible();
    });

    it('describes a key last used after the table read the time as used now', async () => {
      await renderTable(signedIn([userKey('ak_3', 'Worker', { last_used_at: Date.now() + 5 * 60_000 })]));

      expect(await within(await loadedTable()).findByRole('cell', { name: 'now' })).toBeVisible();
    });

    it('shows loading until the first page arrives', async () => {
      serveFapi(signedIn());
      const list = holdRequests('get', '/api_keys');
      await renderWithClerk(<APIKeysTable subject={alice.id} />);

      expect(await query.status.wait()).toHaveTextContent('Loading API keys');
      expect(within(table()).getByRole('columnheader', { name: 'Name' })).toBeVisible();
      expect(within(table()).getAllByRole('row')).toHaveLength(1);
      expect(within(table()).getAllByRole('row', { hidden: true })).toHaveLength(4);
      expect(within(table()).queryByRole('button')).toBeNull();
      expect(query.searchbox('Search API keys')).toBeDisabled();
      expect(query.button('Create API key')).toBeDisabled();
      list.release();
      expect(await within(await loadedTable()).findByText('Web app')).toBeVisible();
      expect(query.status()).toHaveTextContent('API keys loaded');
      expect(within(table()).getAllByRole('row')).toHaveLength(3);
    });

    it('shows its skeleton, not the fallback, while the first page loads', async () => {
      serveFapi(signedIn());
      const list = holdRequests('get', '/api_keys');
      await renderWithClerk(
        <APIKeysTable
          subject={alice.id}
          fallback={<p>Unavailable</p>}
        />,
      );

      expect(await query.status.wait()).toHaveTextContent('Loading API keys');
      expect(query.text.maybe('Unavailable')).toBeNull();
      list.release();
      expect(await within(await loadedTable()).findByText('Web app')).toBeVisible();
    });

    it('explains when the user has no keys', async () => {
      await renderTable(signedIn([]));

      expect(await query.text.wait('No API Keys created')).toBeVisible();
      expect(query.text('API keys allow apps and scripts to access your account without signing in.')).toBeVisible();
    });

    it('treats a blank search as no search', async () => {
      await renderTable(signedIn([]));
      await query.text.wait('No API Keys created');

      await type('   ', query.searchbox('Search API keys'));

      expect(query.text('No API Keys created')).toBeVisible();
      expect(query.text.maybe(/did not return any results/)).toBeNull();
    });

    it('uses the messages it is given over its own', async () => {
      await renderTable(signedIn([]), { messages: { noKeys: 'Nothing here yet' } });

      expect(await query.text.wait('Nothing here yet')).toBeVisible();
    });

    it('uses the localization of its provider', async () => {
      serveFapi(signedIn([webApp, ...manyKeys]));
      await renderWithClerk(
        <MosaicProvider
          localization={{
            overrides: {
              'apiKeys.search': 'Find a key',
              'apiKeys.range': 'Clés {start} à {end} sur {total}',
              'apiKeys.firstPage': 'Première page',
              'apiKeys.lastPage': 'Dernière page',
              'apiKeys.expires': 'Expiration: {expiresDate}',
              'apiKeys.revokeTitle': 'Retirer {name} ?',
            },
          }}
        >
          <APIKeysTable subject={alice.id} />
        </MosaicProvider>,
      );

      expect(await within(await loadedTable()).findByText('Expiration: Dec 31, 2027')).toBeVisible();
      expect(query.searchbox('Find a key')).toBeVisible();
      expect(query.text(`Clés 1 à 10 sur ${manyKeys.length + 1}`)).toBeVisible();
      expect(query.button('Première page')).toBeVisible();
      expect(query.button('Dernière page')).toBeVisible();
      await click(query.button('Manage Web app'));
      await click(query.menuitem('Revoke key'));
      const dialog = await query.alertdialog.wait('Retirer Web app ?');
      await waitFor(() => expect(dialog).toBeVisible());
    });

    it('explains a failed load instead of showing no keys, and loads again on retry', { timeout: 20_000 }, async () => {
      let failing = true;
      serveFapi(signedIn());
      worker.use(
        http.get(fapiUrl('/api_keys'), () =>
          failing
            ? HttpResponse.json({ errors: [{ code: 'internal_error', message: 'internal_error' }] }, { status: 400 })
            : undefined,
        ),
      );
      await renderWithClerk(<APIKeysTable subject={alice.id} />);

      await waitFor(() => expect(query.status()).toHaveTextContent('Could not load API keys'), {
        timeout: 15_000,
      });
      expect(within(table()).getByText('Could not load API keys')).toBeVisible();
      expect(query.text.maybe('No API Keys created')).toBeNull();

      failing = false;
      await click(query.button('Try again'));
      expect(await within(await loadedTable()).findByText('Web app')).toBeVisible();
    });
  });

  describe('availability', () => {
    it('renders the fallback when signed out', async () => {
      await expectFallback(signedIn([], { client: fapiClient([]) }));
    });

    it('renders the fallback when user API keys are disabled', async () => {
      await expectFallback(
        signedIn([], { environment: fapiEnvironment({ api_keys_settings: { orgs_api_keys_enabled: true } }) }),
      );
    });

    it('renders the fallback for a user other than the signed-in one', async () => {
      await expectFallback(signedIn(), { subject: 'user_2' });
    });
  });

  describe('searching', () => {
    it('lists only matching keys and explains when nothing matches', async () => {
      await renderTable();
      await within(await loadedTable()).findByText('CI pipeline');
      const search = query.searchbox('Search API keys');

      await type('web', search);
      await waitFor(() => expect(within(table()).queryByText('CI pipeline')).toBeNull());
      expect(within(table()).getByText('Web app')).toBeVisible();

      await clear(search);
      await type('nothing', search);
      expect(await query.text.wait('Your search for "nothing" did not return any results.')).toBeVisible();
    });

    it('clears the search and keeps focus in it', async () => {
      await renderTable();
      await within(await loadedTable()).findByText('CI pipeline');
      const search = query.searchbox('Search API keys');
      await type('web', search);
      await waitFor(() => expect(within(table()).queryByText('CI pipeline')).toBeNull());

      await click(query.button('Clear search'));

      expect(search).toHaveValue('');
      expect(search).toHaveFocus();
      expect(await within(await loadedTable()).findByText('CI pipeline')).toBeVisible();
    });

    it('returns to the first page for a new search', async () => {
      await renderTable(signedIn(manyKeys));

      await click(await query.button.wait('Next API keys page'));
      expect(await within(await loadedTable()).findByText('Key 11')).toBeVisible();

      await type('Key 1', query.searchbox('Search API keys'));
      expect(await within(await loadedTable()).findByText('Key 10')).toBeVisible();
      expect(within(table()).getByText('Key 1')).toBeVisible();
    });
  });

  describe('paging', () => {
    it('moves between pages of keys', async () => {
      await renderTable(signedIn(manyKeys));

      expect(await within(await loadedTable()).findByText('Key 1')).toBeVisible();
      expect(query.text('1/2')).toBeVisible();

      const next = holdRequests('get', '/api_keys');
      await click(query.button('Next API keys page'));
      await waitFor(() => expect(table()).toHaveAttribute('aria-busy', 'true'));
      expect(within(table()).getByText('Key 1')).toBeVisible();
      expect(query.button('Previous API keys page')).toBeDisabled();
      expect(query.button('Next API keys page')).toBeDisabled();
      next.release();
      expect(await within(await loadedTable()).findByText('Key 11')).toBeVisible();
      expect(within(table()).queryByText('Key 1')).toBeNull();

      await click(query.button('Previous API keys page'));
      expect(await within(await loadedTable()).findByText('Key 1')).toBeVisible();
    });

    it('uses a configured page size', async () => {
      await renderTable(signedIn(manyKeys), { perPage: 5 });

      expect(await within(await loadedTable()).findByText('Key 5')).toBeVisible();
      expect(within(table()).queryByText('Key 6')).toBeNull();
      expect(query.text('1/3')).toBeVisible();

      await click(query.button('Next API keys page'));
      expect(await within(await loadedTable()).findByText('Key 6')).toBeVisible();
      expect(within(table()).queryByText('Key 5')).toBeNull();
    });

    it.each([0, -1, 2.5])('uses the default page size when the configured one is %s', async perPage => {
      await renderTable(signedIn(manyKeys), { perPage });

      expect(await within(await loadedTable()).findByText('Key 10')).toBeVisible();
      expect(within(table()).queryByText('Key 11')).toBeNull();
      expect(query.text('1/2')).toBeVisible();
    });
  });

  describe('creating a key', () => {
    it('creates a key for the user, shows its secret once, and lists it', async () => {
      const { fapi } = await renderTable();
      const dialog = await openCreate();

      await fillCreate(dialog, 'Deploy', '7 Days');
      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));

      const secret = await within(dialog).findByRole('textbox', { name: 'API key' });
      const [created] = fapi.apiKeys;
      expect(created).toMatchObject({ name: 'Deploy', subject: alice.id });
      expect(created.expiration).toBeGreaterThan(Date.now() + 6 * DAY);
      expect(secret).toHaveValue(`ak_secret_${created.id}`);

      await click(within(dialog).getByRole('button', { name: 'Copy and close' }));
      await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
      expect(await within(await loadedTable()).findByText('Deploy')).toBeVisible();
    });

    it('shows the secret without waiting for the list to refresh', async () => {
      const { fapi } = await renderTable();
      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      const refresh = holdRequests('get', '/api_keys');

      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));

      expect(await within(dialog).findByRole('textbox', { name: 'API key' })).toHaveValue(
        `ak_secret_${fapi.apiKeys[0].id}`,
      );
      refresh.release();
      expect(await within(await loadedTable(() => query.table.hidden('API Keys'))).findByText('Deploy')).toBeVisible();
    });

    it('copies the secret without closing the dialog', async () => {
      await navigator.clipboard.writeText('');
      const { fapi } = await renderTable();
      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));

      await click(await within(dialog).findByRole('button', { name: 'Copy API key' }));

      await expect(navigator.clipboard.readText()).resolves.toBe(`ak_secret_${fapi.apiKeys[0].id}`);
      expect(query.alertdialog('Copy your API Key')).toBeVisible();
    });

    it('keeps the secret open on an outside click and on Escape until it is copied', async () => {
      await renderTable();
      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));
      await within(dialog).findByRole('textbox', { name: 'API key' });
      const backdrop = document.querySelector('.cl-dialog-backdrop');
      if (!backdrop) {
        throw new Error('Expected the dialog backdrop');
      }

      await click(backdrop);
      expect(dialog).not.toHaveAttribute('data-closed');
      expect(query.alertdialog('Copy your API Key')).toBeVisible();

      await press.Escape();
      expect(dialog).not.toHaveAttribute('data-closed');
      expect(query.alertdialog('Copy your API Key')).toBeVisible();

      await click(within(dialog).getByRole('button', { name: 'Copy API key' }));
      await press.Escape();
      await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    });

    it('keeps the secret open on Escape while a copy is pending', async () => {
      await renderTable();
      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));
      await within(dialog).findByRole('textbox', { name: 'API key' });
      let rejectCopy: (error: Error) => void = () => undefined;
      vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(
        () =>
          new Promise<void>((_, reject) => {
            rejectCopy = reject;
          }),
      );

      await click(within(dialog).getByRole('button', { name: 'Copy and close' }));
      await press.Escape();
      expect(query.alertdialog('Copy your API Key')).toBeVisible();

      rejectCopy(new Error('blocked'));
      await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('Could not copy'));
      expect(query.alertdialog('Copy your API Key')).toBeVisible();
    });

    it('keeps the secret open on Escape while a retried copy is pending', async () => {
      await renderTable();
      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));
      await within(dialog).findByRole('textbox', { name: 'API key' });
      vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('blocked'));
      await click(within(dialog).getByRole('button', { name: 'Copy and close' }));
      await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('Could not copy'));
      vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(() => new Promise<void>(() => undefined));

      await click(within(dialog).getByRole('button', { name: 'Copy and close' }));
      await press.Escape();

      expect(query.alertdialog('Copy your API Key')).toBeVisible();
    });

    it('clears the copy error when an overlapping copy succeeds after one fails', async () => {
      await renderTable();
      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));
      await within(dialog).findByRole('textbox', { name: 'API key' });
      const first = deferred<void>();
      const second = deferred<void>();
      vi.spyOn(navigator.clipboard, 'writeText').mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

      await click(within(dialog).getByRole('button', { name: 'Copy API key' }));
      await click(within(dialog).getByRole('button', { name: 'Copy API key' }));
      first.reject(new Error('blocked'));
      await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('Could not copy'));
      second.resolve();

      await waitFor(() => expect(within(dialog).getByRole('alert')).not.toHaveTextContent('Could not copy'));
    });

    it('closes the secret on Escape after a failed copy', async () => {
      await renderTable();
      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));
      await within(dialog).findByRole('textbox', { name: 'API key' });
      vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('blocked'));

      await click(within(dialog).getByRole('button', { name: 'Copy and close' }));
      await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('Could not copy'));
      await press.Escape();

      await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    });

    it('explains a failed copy', async () => {
      await renderTable();
      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));
      await within(dialog).findByRole('textbox', { name: 'API key' });
      vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('blocked'));

      await click(within(dialog).getByRole('button', { name: 'Copy and close' }));
      await waitFor(() =>
        expect(within(dialog).getByRole('alert')).toHaveTextContent('Could not copy the API key. Try again.'),
      );
      expect(dialog).toBeVisible();
    });

    it('focuses the name and requires an expiration', async () => {
      await renderTable();
      const dialog = await openCreate();
      const name = within(dialog).getByRole('textbox', { name: 'Secret key name' });
      const add = within(dialog).getByRole('button', { name: 'Add API Key' });

      await waitFor(() => expect(name).toHaveFocus());
      await type('Deploy', name);
      expect(add).toHaveAttribute('aria-disabled', 'true');

      await click(within(dialog).getByRole('combobox', { name: /^Expiration/ }));
      expect(query.option.all().map(option => option.textContent)).toEqual([
        'Never',
        '1 Day',
        '7 Days',
        '30 Days',
        '60 Days',
        '90 Days',
        '180 Days',
        '1 Year',
      ]);
      await click(query.option('Never'));
      await waitFor(() => expect(within(dialog).getByText('This key will never expire')).toBeVisible());
      expect(add).not.toHaveAttribute('aria-disabled');
    });

    it('requires a name longer than two characters', async () => {
      await renderTable();
      const dialog = await openCreate();
      const add = within(dialog).getByRole('button', { name: 'Add API Key' });

      await fillCreate(dialog, 'ab', 'Never');
      expect(add).toHaveAttribute('aria-disabled', 'true');

      await type('c', within(dialog).getByRole('textbox', { name: 'Secret key name' }));
      expect(add).not.toHaveAttribute('aria-disabled');
    });

    it('holds the form while the key is created', async () => {
      await renderTable();
      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      const create = holdRequests('post', '/api_keys');

      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));
      await waitFor(() =>
        expect(within(dialog).getByRole('textbox', { name: 'Secret key name' })).toHaveAttribute(
          'aria-disabled',
          'true',
        ),
      );
      expect(within(dialog).getByRole('button', { name: 'Add API Key' })).toHaveAttribute('aria-busy', 'true');

      create.release();
      expect(await within(dialog).findByRole('textbox', { name: 'API key' })).toBeVisible();
    });

    it('explains a name that is already taken and keeps the form', async () => {
      await renderTable();
      const dialog = await openCreate();

      await fillCreate(dialog, 'Web app', 'Never');
      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));

      await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('API Key name already exists.'));
      expect(within(dialog).getByRole('textbox', { name: 'Secret key name' })).toHaveValue('Web app');
    });

    it('explains when the usage limit is reached', async () => {
      await renderTable();
      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      const create = holdRequests('post', '/api_keys');

      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));
      create.fail('token_quota_exceeded');

      await waitFor(() =>
        expect(within(dialog).getByRole('alert')).toHaveTextContent(
          'You have reached your usage limit. You can remove the limit by upgrading to a paid plan.',
        ),
      );
    });

    it('explains a failure Clerk cannot describe with the create error', async () => {
      await renderTable();
      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      worker.use(http.post(fapiUrl('/api_keys'), () => HttpResponse.json({ errors: [] }, { status: 500 })));

      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));

      await waitFor(() =>
        expect(within(dialog).getByRole('alert')).toHaveTextContent('Could not create the API key. Try again.'),
      );
    });

    it('explains a created key that came back without its secret and lists it', async () => {
      const consoleError = vi.spyOn(console, 'error');
      const { fapi } = await renderTable();
      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      worker.use(
        http.post(
          fapiUrl('/api_keys'),
          () => {
            const created = userKey('ak_new', 'Deploy');
            fapi.apiKeys = [created, ...fapi.apiKeys];
            return HttpResponse.json(created);
          },
          { once: true },
        ),
      );

      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));

      await waitFor(() =>
        expect(within(dialog).getByRole('alert')).toHaveTextContent(
          'The API key was created, but its secret could not be shown. Revoke it and create a new one.',
        ),
      );
      expect(await within(await loadedTable(() => query.table.hidden('API Keys'))).findByText('Deploy')).toBeVisible();
      expect(consoleError).not.toHaveBeenCalledWith('[Clerk] Could not localize error', expect.anything());
    });

    it('creates a key with an optional description when descriptions are enabled', async () => {
      const { fapi } = await renderTable(signedIn(), { showDescription: true });
      const dialog = await openCreate();

      await fillCreate(dialog, 'Deploy', 'Never');
      await type('  For deploys  ', within(dialog).getByRole('textbox', { name: 'Description' }));
      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));

      await within(dialog).findByRole('textbox', { name: 'API key' });
      expect(fapi.apiKeys[0]).toMatchObject({ name: 'Deploy', description: 'For deploys' });
    });

    it('asks for no description unless descriptions are enabled', async () => {
      await renderTable();
      const dialog = await openCreate();

      expect(within(dialog).queryByRole('textbox', { name: 'Description' })).toBeNull();
    });
  });

  describe('refreshing after a create', () => {
    it('hides paging while every key fits on one page', async () => {
      await renderTable();

      expect(await within(await loadedTable()).findByText('Web app')).toBeVisible();
      expect(query.button.maybe('Next API keys page')).toBeNull();
    });

    it('pages the keys once a new key overflows the page', async () => {
      await renderTable(signedIn(manyKeys.slice(0, 10)));
      expect(await within(await loadedTable()).findByText('Key 10')).toBeVisible();
      expect(query.button.maybe('Next API keys page')).toBeNull();

      await createKey('Deploy');

      expect(await within(await loadedTable()).findByText('Deploy')).toBeVisible();
      expect(query.text('1/2')).toBeVisible();
      expect(within(table()).queryByText('Key 10')).toBeNull();
    });

    it('lists a new key that matches the active search', async () => {
      await renderTable();
      await within(await loadedTable()).findByText('Web app');
      await type('deploy', query.searchbox('Search API keys'));
      expect(await query.text.wait('Your search for "deploy" did not return any results.')).toBeVisible();

      await createKey('Deploy');

      expect(await within(await loadedTable()).findByText('Deploy')).toBeVisible();
      expect(within(table()).queryByText('Web app')).toBeNull();
    });

    it('stays on the second page and refreshes it', async () => {
      await renderTable(signedIn(manyKeys));
      await click(await query.button.wait('Next API keys page'));
      expect(await within(await loadedTable()).findByText('Key 11')).toBeVisible();

      await createKey('Deploy');

      expect(await within(await loadedTable()).findByText('Key 10')).toBeVisible();
      expect(within(table()).getByText('Key 11')).toBeVisible();
      expect(query.text('2/2')).toBeVisible();
    });

    it('lists every key from creates in quick succession', async () => {
      await renderTable();
      await within(await loadedTable()).findByText('Web app');

      await createKey('First');
      await createKey('Second');
      await createKey('Third');

      for (const name of ['First', 'Second', 'Third', 'Web app', 'CI pipeline']) {
        expect(await within(await loadedTable()).findByText(name)).toBeVisible();
      }
    });
  });

  describe('revoking a key', () => {
    it('revokes the key once its name is typed and removes it from the list', async () => {
      const { fapi } = await renderTable();
      const dialog = await openRevoke('Web app');

      await click(within(dialog).getByRole('button', { name: 'Revoke key' }));

      await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
      await waitFor(() => expect(within(table()).queryByText('Web app')).toBeNull());
      expect(within(table()).getByText('CI pipeline')).toBeVisible();
      expect(fapi.apiKeys.find(key => key.id === webApp.id)?.revoked).toBe(true);
    });

    it('revokes only once the exact name is typed', async () => {
      const { fapi } = await renderTable();
      const dialog = await startRevoke('Web app');

      await type('web app\n', within(dialog).getByRole('textbox', { name: 'Type “Web app” below to continue' }));
      expect(within(dialog).getByRole('button', { name: 'Revoke key' })).toHaveAttribute('aria-disabled', 'true');

      await click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
      expect(fapi.apiKeys.find(key => key.id === webApp.id)?.revoked).toBeFalsy();
    });

    it('holds the dialog while the key is revoked', async () => {
      await renderTable();
      const dialog = await openRevoke('Web app');
      const revoke = holdRequests('post', `/api_keys/${webApp.id}/revoke`);

      await click(within(dialog).getByRole('button', { name: 'Revoke key' }));
      await waitFor(() => expect(within(dialog).getByRole('textbox')).toBeDisabled());
      expect(within(dialog).getByRole('button', { name: 'Revoke key' })).toHaveAttribute('aria-busy', 'true');

      revoke.release();
      await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    });

    it('explains a failed revoke, keeps the dialog open, and revokes on retry', async () => {
      const { fapi } = await renderTable();
      const dialog = await openRevoke('Web app');
      failRevokeOnce(webApp.id);

      await click(within(dialog).getByRole('button', { name: 'Revoke key' }));

      await waitFor(() =>
        expect(within(dialog).getByRole('textbox')).toHaveAccessibleDescription('api_key_revoke_failed'),
      );
      expect(within(dialog).getByRole('textbox')).toHaveValue('Web app');

      await click(within(dialog).getByRole('button', { name: 'Revoke key' }));
      await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
      expect(fapi.apiKeys.find(key => key.id === webApp.id)?.revoked).toBe(true);
    });

    it('starts each revoke without the previous failure', async () => {
      await renderTable();
      const first = await openRevoke('Web app');
      failRevokeOnce(webApp.id);
      await click(within(first).getByRole('button', { name: 'Revoke key' }));
      await waitFor(() =>
        expect(within(first).getByRole('textbox')).toHaveAccessibleDescription('api_key_revoke_failed'),
      );
      await click(within(first).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());

      const second = await startRevoke('CI pipeline');

      expect(within(second).getByRole('textbox')).toHaveValue('');
      expect(within(second).getByRole('textbox')).not.toHaveAccessibleDescription('api_key_revoke_failed');
    });

    it('returns to the previous page when the last key on a page is revoked', async () => {
      await renderTable(signedIn(manyKeys));
      await click(await query.button.wait('Next API keys page'));
      const dialog = await openRevoke('Key 11');

      await click(within(dialog).getByRole('button', { name: 'Revoke key' }));

      expect(await within(await loadedTable()).findByText('Key 1')).toBeVisible();
      await waitFor(() => expect(query.button.maybe('Next API keys page')).toBeNull());
    });
  });

  describe('for an organization', () => {
    const readKeys = 'org:sys_api_keys:read';
    const manageKeys = 'org:sys_api_keys:manage';
    const orgKey = fapiApiKey({
      id: 'ak_org',
      name: 'Org key',
      subject: acme.id,
      created_at: Date.UTC(2026, 0, 5, 12),
    });

    function memberOfAcme(permissions: string[], apiKeys: ApiKeyJSON[] = [orgKey, webApp]): FakeFapiSeed {
      const member = fapiUser({ ...alice, organization_memberships: [fapiMembership(acme, { permissions })] });
      return signedIn(apiKeys, {
        client: fapiClient([fapiSession({ id: 'sess_1', user: member, last_active_organization_id: acme.id })]),
      });
    }

    it("lists the organization's keys and lets a manager create one for it", async () => {
      const { fapi } = await renderTable(memberOfAcme([readKeys, manageKeys]), { subject: acme.id });

      expect(await within(await loadedTable()).findByText('Org key')).toBeVisible();
      expect(within(table()).queryByText('Web app')).toBeNull();

      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));
      await within(dialog).findByRole('textbox', { name: 'API key' });
      expect(fapi.apiKeys[0]).toMatchObject({ name: 'Deploy', subject: acme.id });
    });

    it("lists the organization's keys when user API keys are disabled", async () => {
      await renderTable(
        {
          ...memberOfAcme([readKeys]),
          environment: fapiEnvironment({
            api_keys_settings: { user_api_keys_enabled: false, orgs_api_keys_enabled: true },
          }),
        },
        { subject: acme.id },
      );

      expect(await within(await loadedTable()).findByText('Org key')).toBeVisible();
    });

    it('is read-only without permission to manage keys', async () => {
      await renderTable(memberOfAcme([readKeys]), { subject: acme.id });

      expect(await within(await loadedTable()).findByText('Org key')).toBeVisible();
      expect(query.button.maybe('Create API key')).toBeNull();
      expect(query.button.maybe('Manage Org key')).toBeNull();
      expect(query.columnheader.maybe('Actions')).toBeNull();
    });

    it('lets a manager without permission to read keys create one', async () => {
      const { fapi } = await renderTable(memberOfAcme([manageKeys]), { subject: acme.id });

      expect(await query.text.wait('No API Keys created')).toBeVisible();
      expect(within(table()).queryByText('Org key')).toBeNull();

      const dialog = await openCreate();
      await fillCreate(dialog, 'Deploy', 'Never');
      await click(within(dialog).getByRole('button', { name: 'Add API Key' }));
      await within(dialog).findByRole('textbox', { name: 'API key' });
      expect(fapi.apiKeys[0]).toMatchObject({ name: 'Deploy', subject: acme.id });
    });

    it('renders the fallback without permission to read or manage keys', async () => {
      await expectFallback(memberOfAcme([]), { subject: acme.id });
    });

    it('renders the fallback for an organization other than the active one', async () => {
      await expectFallback(memberOfAcme([readKeys, manageKeys]), { subject: 'org_2' });
    });

    it('renders the fallback when organization API keys are disabled', async () => {
      await expectFallback(
        {
          ...memberOfAcme([readKeys, manageKeys]),
          environment: fapiEnvironment({ api_keys_settings: { user_api_keys_enabled: true } }),
        },
        { subject: acme.id },
      );
    });

    it('starts over on the first page with no search when the subject changes', async () => {
      const orgKeys = Array.from({ length: 11 }, (_, index) =>
        fapiApiKey({ id: `ak_org_${index + 1}`, name: `Org key ${index + 1}`, subject: acme.id }),
      );
      const { rerender } = await renderTable(memberOfAcme([readKeys], [...orgKeys, ...manyKeys]), {
        subject: acme.id,
      });
      await click(await query.button.wait('Next API keys page'));
      expect(await within(await loadedTable()).findByText('Org key 11')).toBeVisible();
      await type('Org', query.searchbox('Search API keys'));

      await rerender(<APIKeysTable subject={alice.id} />);

      expect(await within(await loadedTable()).findByText('Key 1')).toBeVisible();
      expect(query.searchbox('Search API keys')).toHaveValue('');
      expect(query.text('1/2')).toBeVisible();
    });

    it('explains what organization keys are for', async () => {
      await renderTable(memberOfAcme([readKeys], []), { subject: acme.id });

      expect(
        await query.text.wait('API keys allow apps and scripts to access your organization without signing in.'),
      ).toBeVisible();
    });
  });
});
