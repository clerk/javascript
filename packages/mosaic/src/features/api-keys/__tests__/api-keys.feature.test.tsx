import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { type FakeFapiSeed, serveFapi } from '../../../__tests__/feature/fake-fapi';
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
import type { APIKeysProps } from '../api-keys';
import { APIKeys } from '../api-keys';

const acme = fapiOrganization({ id: 'org_1', name: 'Acme' });

const alice = fapiUser({
  id: 'user_1',
  first_name: 'Alice',
  email_addresses: [fapiEmailAddress({ id: 'idn_alice', email_address: 'alice@example.com' })],
  organization_memberships: [
    fapiMembership(acme, { permissions: ['org:sys_api_keys:read', 'org:sys_api_keys:manage'] }),
  ],
});

const personalKey = fapiApiKey({ id: 'ak_user', name: 'Personal script', subject: alice.id });
const orgKey = fapiApiKey({ id: 'ak_org', name: 'Acme deploys', subject: acme.id });

const environment = fapiEnvironment({
  api_keys_settings: { user_api_keys_enabled: true, orgs_api_keys_enabled: true },
});

function signedIn(activeOrganizationId: string | null): FakeFapiSeed {
  return {
    environment,
    client: fapiClient([fapiSession({ id: 'sess_1', user: alice, last_active_organization_id: activeOrganizationId })]),
    apiKeys: [personalKey, orgKey],
  };
}

function tree(props: APIKeysProps = {}) {
  return (
    <div data-testid='host'>
      <APIKeys {...props} />
    </div>
  );
}

async function loadedTable() {
  await screen.findByText('API keys loaded');
  return screen.getByRole('table', { name: 'API Keys' });
}

describe('APIKeys', () => {
  it("lists the signed-in user's keys when no organization is active", async () => {
    serveFapi(signedIn(null));
    await renderWithClerk(tree());

    const table = await loadedTable();
    expect(within(table).getByText('Personal script')).toBeVisible();
    expect(within(table).queryByText('Acme deploys')).toBeNull();
  });

  it("lists the active organization's keys", async () => {
    serveFapi(signedIn(acme.id));
    await renderWithClerk(tree());

    const table = await loadedTable();
    expect(within(table).getByText('Acme deploys')).toBeVisible();
    expect(within(table).queryByText('Personal script')).toBeNull();
  });

  it('renders nothing, not even its fallback, when nobody is signed in', async () => {
    serveFapi({ environment, client: fapiClient() });
    await renderWithClerk(tree({ fallback: <output>Loading</output> }));

    expect(screen.getByTestId('host')).toBeEmptyDOMElement();
  });
});
