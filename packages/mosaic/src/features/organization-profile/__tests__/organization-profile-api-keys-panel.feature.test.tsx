import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import {
  fapiApiKey,
  fapiClient,
  fapiEnvironment,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { OrganizationProfileApiKeysPanel } from '../organization-profile-api-keys-panel';

const acme = fapiOrganization({ id: 'org_1', name: 'Acme' });

const alice = fapiUser({
  id: 'user_1',
  first_name: 'Alice',
  organization_memberships: [fapiMembership(acme, { permissions: ['org:sys_api_keys:read'] })],
});

function serve(
  apiKeysSettings: { user_api_keys_enabled: boolean; orgs_api_keys_enabled: boolean },
  activeOrganizationId: string | null = acme.id,
) {
  serveFapi({
    environment: fapiEnvironment({ api_keys_settings: apiKeysSettings }),
    client: fapiClient([fapiSession({ id: 'sess_1', user: alice, last_active_organization_id: activeOrganizationId })]),
    apiKeys: [fapiApiKey({ id: 'ak_org', name: 'Org key', subject: acme.id })],
  });
}

describe('OrganizationProfileApiKeysPanel', () => {
  it("lists the organization's keys when organization API keys are enabled", async () => {
    serve({ user_api_keys_enabled: false, orgs_api_keys_enabled: true });
    await renderWithClerk(<OrganizationProfileApiKeysPanel />);

    expect(await screen.findByText('Org key')).toBeVisible();
  });

  it('renders the fallback while Clerk loads', async () => {
    serve({ user_api_keys_enabled: false, orgs_api_keys_enabled: true });
    const loading = renderWithClerk(<OrganizationProfileApiKeysPanel fallback={<p>Loading keys</p>} />);
    try {
      expect(screen.getByText('Loading keys')).toBeInTheDocument();
    } finally {
      await loading;
    }
    expect(await screen.findByText('Org key')).toBeVisible();
  });

  it('renders nothing, not the fallback, when only user API keys are enabled', async () => {
    serve({ user_api_keys_enabled: true, orgs_api_keys_enabled: false });
    await renderWithClerk(<OrganizationProfileApiKeysPanel fallback={<p>Loading keys</p>} />);

    expect(screen.queryByText('Loading keys')).toBeNull();
    expect(screen.queryByText('API Keys')).toBeNull();
  });

  it('renders nothing, not the fallback, when no organization is active', async () => {
    serve({ user_api_keys_enabled: true, orgs_api_keys_enabled: true }, null);
    await renderWithClerk(<OrganizationProfileApiKeysPanel fallback={<p>Loading keys</p>} />);

    expect(screen.queryByText('Loading keys')).toBeNull();
    expect(screen.queryByText('API Keys')).toBeNull();
  });
});
