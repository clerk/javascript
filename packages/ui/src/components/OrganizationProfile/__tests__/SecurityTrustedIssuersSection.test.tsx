import { ClerkAPIResponseError } from '@clerk/shared/error';
import { within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { clearFetchCache } from '@/hooks/useFetch';
import { bindCreateFixtures } from '@/test/create-fixtures';
import { render, screen, waitFor } from '@/test/utils';
import { VirtualRouter } from '@/ui/router';

import { OrganizationProfile } from '..';
import { OrganizationProfileRoutes } from '../OrganizationProfileRoutes';
import { OrganizationSecurityPage } from '../OrganizationSecurityPage';

const { createFixtures } = bindCreateFixtures('OrganizationProfile');

type Fixture = Parameters<Parameters<typeof createFixtures>[0]>[0];

const SECTION_TITLE = 'Trusted identity providers';
const SSO_DESCRIPTION = 'Require members with a matching email domain to sign in through your identity provider.';

const withSecurityPage =
  ({ selfServeSSO = false, permissions }: { selfServeSSO?: boolean; permissions: string[] }) =>
  (f: Fixture) => {
    f.withEnterpriseSso({ selfServeSSO });
    f.withEmailAddress();
    f.withOrganizations();
    f.withOrganizationDomains(undefined, 'org:member');
    f.withUser({
      email_addresses: ['test@clerk.com'],
      organization_memberships: [{ name: 'Org1', self_serve_sso_enabled: selfServeSSO, permissions }],
    });
  };

const TRUSTED_ISSUERS_PERMISSION = 'org:sys_trusted_issuers:manage';

const connection = {
  id: 'ent_1',
  name: 'Acme Okta',
  provider: 'saml_okta',
  active: true,
  organizationId: 'Org1',
  domains: ['acme.com'],
} as any;

const oidcConnection = {
  id: 'ent_2',
  name: 'Globex Entra',
  provider: 'oidc_custom',
  active: true,
  organizationId: 'Org1',
  domains: [],
  oauthConfig: { discoveryUrl: 'https://login.globex.com/.well-known/openid-configuration' },
} as any;

const trustedIssuer = (overrides: Record<string, unknown> = {}) =>
  ({
    id: 'oti_1',
    issuer: 'https://acme.okta.com',
    tenant: null,
    jwksUri: 'https://acme.okta.com/oauth2/v1/keys',
    enterpriseConnectionId: null,
    allowedClientIds: [],
    accessTokenTtl: null,
    status: {
      state: 'working',
      lastUsedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      lastFailedAt: null,
      lastFailureReason: null,
      lastFailureDetail: null,
    },
    createdAt: new Date(1700000000000),
    updatedAt: new Date(1700000000000),
    ...overrides,
  }) as any;

const renderPage = (wrapper: React.ComponentType<{ children?: React.ReactNode }>) =>
  render(<OrganizationSecurityPage contentRef={{ current: null }} />, { wrapper });

const openRowMenu = async (userEvent: ReturnType<typeof render>['userEvent'], action: string) => {
  await userEvent.click(
    within(document.querySelector('.cl-profileSection__trustedIssuers') as HTMLElement).getByRole('button', {
      name: /open menu/i,
    }),
  );
  await userEvent.click(await screen.findByRole('menuitem', { name: action }));
};

describe('Trusted identity providers', () => {
  beforeEach(() => {
    clearFetchCache();
  });

  describe('security page section', () => {
    it('is hidden when the member lacks the trusted issuers permission', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ selfServeSSO: true, permissions: ['org:sys_entconns:manage'] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([]);

      renderPage(wrapper);

      expect(await screen.findByText(SSO_DESCRIPTION)).toBeInTheDocument();
      expect(screen.queryByText(SECTION_TITLE)).not.toBeInTheDocument();
      expect(fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers).not.toHaveBeenCalled();
    });

    it('hides itself when the ID-JAG grant is off on the instance', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ selfServeSSO: true, permissions: ['org:sys_entconns:manage', TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockRejectedValue(
        new ClerkAPIResponseError('Forbidden', {
          data: [{ code: 'feature_not_enabled', message: 'not enabled', long_message: 'not enabled' }],
          status: 403,
        }),
      );

      renderPage(wrapper);

      expect(await screen.findByText(SSO_DESCRIPTION)).toBeInTheDocument();
      await waitFor(() => expect(fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers).toHaveBeenCalled());
      expect(screen.queryByText(SECTION_TITLE)).not.toBeInTheDocument();
    });

    it('shows only the trusted issuers section to a member who can manage nothing else', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({ data: [], total_count: 0 });

      renderPage(wrapper);

      expect(await screen.findByText(SECTION_TITLE)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Add identity provider' })).toBeInTheDocument();
      expect(screen.queryByText(SSO_DESCRIPTION)).not.toBeInTheDocument();
    });

    it('lists each issuer with its status and when it was last used', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({
        data: [
          trustedIssuer({ tenant: 'acme-prod' }),
          trustedIssuer({
            id: 'oti_2',
            issuer: 'https://login.globex.com',
            status: {
              state: 'never_used',
              lastUsedAt: null,
              lastFailedAt: null,
              lastFailureReason: null,
              lastFailureDetail: null,
            },
          }),
        ],
        total_count: 2,
      });

      renderPage(wrapper);

      expect(await screen.findByText('https://acme.okta.com')).toBeInTheDocument();
      expect(screen.getByText('Tenant: acme-prod')).toBeInTheDocument();
      expect(screen.getByText('Working')).toBeInTheDocument();
      expect(screen.getByText('Last used 2h ago')).toBeInTheDocument();
      expect(screen.getByText('https://login.globex.com')).toBeInTheDocument();
      expect(screen.getByText('Never used')).toBeInTheDocument();
    });

    it('still renders an issuer whose status it does not recognize', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({
        data: [
          trustedIssuer({
            status: {
              state: 'paused',
              lastUsedAt: null,
              lastFailedAt: null,
              lastFailureReason: null,
              lastFailureDetail: null,
            },
          }),
        ],
        total_count: 1,
      });

      renderPage(wrapper);

      expect(await screen.findByText('https://acme.okta.com')).toBeInTheDocument();
      expect(screen.getByText('Never used')).toBeInTheDocument();
    });

    it('explains why a failing issuer was refused', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({
        data: [
          trustedIssuer({
            status: {
              state: 'failing',
              lastUsedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
              lastFailedAt: new Date(Date.now() - 5 * 60 * 1000),
              lastFailureReason: 'audience_mismatch',
              lastFailureDetail: 'https://other.example.com',
            },
          }),
        ],
        total_count: 1,
      });

      renderPage(wrapper);

      expect(await screen.findByText('Failing')).toBeInTheDocument();
      expect(screen.getByText('Last refused 5m ago')).toBeInTheDocument();
      expect(
        screen.getByText('The last token was refused: audience_mismatch (received https://other.example.com)'),
      ).toBeInTheDocument();
      expect(screen.getByText("Check this app's settings in your identity provider.")).toBeInTheDocument();
    });
  });

  describe('managing issuers', () => {
    it('adds an issuer with a connection and allowed clients', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([connection]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({ data: [], total_count: 0 });
      fixtures.clerk.organization?.oauthTrustedIssuers.createIssuer.mockResolvedValue(trustedIssuer());

      const { userEvent } = renderPage(wrapper);

      await userEvent.click(await screen.findByRole('button', { name: 'Add identity provider' }));
      await userEvent.type(await screen.findByLabelText('Issuer URL'), 'https://a.co');
      await userEvent.type(screen.getByLabelText(/Allowed client IDs/), 'c1, c2 c1');

      await userEvent.click(screen.getByRole('button', { name: /Enterprise connection/ }));
      await userEvent.click(await screen.findByText('Acme Okta (acme.com)'));

      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(fixtures.clerk.organization?.oauthTrustedIssuers.createIssuer).toHaveBeenCalledWith({
          issuer: 'https://a.co',
          tenant: undefined,
          jwksUri: undefined,
          enterpriseConnectionId: 'ent_1',
          allowedClientIds: ['c1', 'c2'],
          accessTokenTtl: undefined,
        }),
      );
      await waitFor(() => expect(fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers).toHaveBeenCalledTimes(2));
    });

    it('shows a rejected connection as an error instead of dropping it', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([connection]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({ data: [], total_count: 0 });
      fixtures.clerk.organization?.oauthTrustedIssuers.createIssuer.mockRejectedValue(
        new ClerkAPIResponseError('Unprocessable', {
          data: [
            {
              code: 'form_param_value_invalid',
              message: 'is invalid',
              long_message: 'enterprise_connection_id is invalid',
              meta: { param_name: 'enterprise_connection_id' },
            },
          ],
          status: 422,
        }),
      );

      const { userEvent } = renderPage(wrapper);

      await userEvent.click(await screen.findByRole('button', { name: 'Add identity provider' }));
      await userEvent.type(await screen.findByLabelText('Issuer URL'), 'https://a.co');
      await userEvent.click(screen.getByRole('button', { name: /Enterprise connection/ }));
      await userEvent.click(await screen.findByText('Acme Okta (acme.com)'));
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('enterprise_connection_id is invalid')).toBeInTheDocument();
    });

    it('leaves out the connection picker when the organization has no connections', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({ data: [], total_count: 0 });

      const { userEvent } = renderPage(wrapper);

      await userEvent.click(await screen.findByRole('button', { name: 'Add identity provider' }));

      expect(await screen.findByLabelText('Issuer URL')).toBeInTheDocument();
      expect(screen.queryByText('Enterprise connection')).not.toBeInTheDocument();
    });

    it('edits only the fields that changed, clearing the client allowlist and the connection', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([connection]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({
        data: [trustedIssuer({ enterpriseConnectionId: 'ent_1', allowedClientIds: ['client_1'] })],
        total_count: 1,
      });
      fixtures.clerk.organization?.oauthTrustedIssuers.updateIssuer.mockResolvedValue(trustedIssuer());

      const { userEvent } = renderPage(wrapper);

      await screen.findByText('https://acme.okta.com');
      await openRowMenu(userEvent, 'Edit');

      expect(await screen.findByText('Edit identity provider')).toBeInTheDocument();
      expect(screen.queryByLabelText('Issuer URL')).not.toBeInTheDocument();

      await userEvent.clear(screen.getByLabelText(/Allowed client IDs/));
      await userEvent.click(screen.getByRole('button', { name: /Enterprise connection/ }));
      await userEvent.click(await screen.findByText('None (match members by verified domain)'));
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(fixtures.clerk.organization?.oauthTrustedIssuers.updateIssuer).toHaveBeenCalledWith('oti_1', {
          jwksUri: undefined,
          enterpriseConnectionId: null,
          allowedClientIds: [],
          accessTokenTtl: undefined,
        }),
      );
    });

    it('caps the token lifetime of a new issuer', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({ data: [], total_count: 0 });
      fixtures.clerk.organization?.oauthTrustedIssuers.createIssuer.mockResolvedValue(trustedIssuer());

      const { userEvent } = renderPage(wrapper);

      await userEvent.click(await screen.findByRole('button', { name: 'Add identity provider' }));
      await userEvent.type(await screen.findByLabelText('Issuer URL'), 'https://a.co');
      await userEvent.click(screen.getByRole('button', { name: /Token lifetime/ }));
      await userEvent.click(await screen.findByText('1 hour'));
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(fixtures.clerk.organization?.oauthTrustedIssuers.createIssuer).toHaveBeenCalledWith(
          expect.objectContaining({ issuer: 'https://a.co', accessTokenTtl: 3600 }),
        ),
      );
    });

    it('lets an OIDC connection with discovery stand in for the issuer', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([connection, oidcConnection]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({ data: [], total_count: 0 });
      fixtures.clerk.organization?.oauthTrustedIssuers.createIssuer.mockResolvedValue(trustedIssuer());

      const { userEvent } = renderPage(wrapper);

      await userEvent.click(await screen.findByRole('button', { name: 'Add identity provider' }));
      expect(await screen.findByRole('button', { name: 'Save' })).toBeDisabled();

      await userEvent.click(screen.getByRole('button', { name: /Enterprise connection/ }));
      await userEvent.click(await screen.findByText('Acme Okta (acme.com)'));
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

      await userEvent.click(screen.getByRole('button', { name: /Enterprise connection/ }));
      await userEvent.click(await screen.findByRole('option', { name: 'Globex Entra' }));
      expect(
        await screen.findByText('Leave empty to use the issuer of the Globex Entra connection.'),
      ).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(fixtures.clerk.organization?.oauthTrustedIssuers.createIssuer).toHaveBeenCalledWith(
          expect.objectContaining({ issuer: undefined, enterpriseConnectionId: 'ent_2' }),
        ),
      );
    });

    it('drops the tenant, keys and connection for a Claude issuer', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([connection]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({ data: [], total_count: 0 });
      fixtures.clerk.organization?.oauthTrustedIssuers.createIssuer.mockResolvedValue(trustedIssuer());

      const { userEvent } = renderPage(wrapper);

      await userEvent.click(await screen.findByRole('button', { name: 'Add identity provider' }));
      await userEvent.click(await screen.findByRole('button', { name: /Enterprise connection/ }));
      await userEvent.click(await screen.findByText('Acme Okta (acme.com)'));
      await userEvent.type(screen.getByLabelText(/Tenant/), 'acme');
      await userEvent.type(screen.getByLabelText(/JWKS URL/), 'https://attacker.test/jwks');
      await userEvent.type(screen.getByLabelText('Issuer URL'), 'https://identity.anthropic.com/issuers/acme');

      expect(await screen.findByText(/Claude reads its keys from the issuer/)).toBeInTheDocument();
      expect(screen.queryByLabelText(/Tenant/)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/JWKS URL/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Enterprise connection/ })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(fixtures.clerk.organization?.oauthTrustedIssuers.createIssuer).toHaveBeenCalledWith({
          issuer: 'https://identity.anthropic.com/issuers/acme',
          tenant: undefined,
          jwksUri: undefined,
          enterpriseConnectionId: undefined,
          allowedClientIds: [],
          accessTokenTtl: undefined,
        }),
      );
    });

    it('keeps the tenant, keys and connection for a look-alike of a Claude issuer', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([connection]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({ data: [], total_count: 0 });

      const { userEvent } = renderPage(wrapper);

      await userEvent.click(await screen.findByRole('button', { name: 'Add identity provider' }));
      await userEvent.type(
        await screen.findByLabelText('Issuer URL'),
        'https://identity.anthropic.com.evil.test/issuers/acme',
      );

      expect(screen.getByLabelText(/Tenant/)).toBeInTheDocument();
      expect(screen.getByLabelText(/JWKS URL/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Enterprise connection/ })).toBeInTheDocument();
      expect(screen.queryByText(/Claude reads its keys from the issuer/)).not.toBeInTheDocument();
    });

    it('edits a Claude issuer without its keys or connection', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([connection]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({
        data: [
          trustedIssuer({
            issuer: 'https://identity.anthropic.com/issuers/acme',
            jwksUri: 'https://identity.anthropic.com/issuers/acme/jwks',
          }),
        ],
        total_count: 1,
      });
      fixtures.clerk.organization?.oauthTrustedIssuers.updateIssuer.mockResolvedValue(trustedIssuer());

      const { userEvent } = renderPage(wrapper);

      await screen.findByText('https://identity.anthropic.com/issuers/acme');
      await openRowMenu(userEvent, 'Edit');

      expect(await screen.findByText('Edit identity provider')).toBeInTheDocument();
      expect(screen.queryByLabelText(/JWKS URL/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Enterprise connection/ })).not.toBeInTheDocument();

      await userEvent.type(screen.getByLabelText(/Allowed client IDs/), 'client_1');
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(fixtures.clerk.organization?.oauthTrustedIssuers.updateIssuer).toHaveBeenCalledWith('oti_1', {
          jwksUri: undefined,
          enterpriseConnectionId: undefined,
          allowedClientIds: ['client_1'],
          accessTokenTtl: undefined,
        }),
      );
    });

    it('removes the token lifetime cap of an existing issuer', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({
        data: [trustedIssuer({ accessTokenTtl: 600 })],
        total_count: 1,
      });
      fixtures.clerk.organization?.oauthTrustedIssuers.updateIssuer.mockResolvedValue(trustedIssuer());

      const { userEvent } = renderPage(wrapper);

      await screen.findByText('https://acme.okta.com');
      await openRowMenu(userEvent, 'Edit');

      await userEvent.click(await screen.findByRole('button', { name: /Token lifetime/ }));
      await userEvent.click(await screen.findByText("No limit (use the client's lifetime)"));
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(fixtures.clerk.organization?.oauthTrustedIssuers.updateIssuer).toHaveBeenCalledWith('oti_1', {
          jwksUri: undefined,
          enterpriseConnectionId: undefined,
          allowedClientIds: undefined,
          accessTokenTtl: null,
        }),
      );
    });

    it('removes an issuer', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({
        data: [trustedIssuer()],
        total_count: 1,
      });
      fixtures.clerk.organization?.oauthTrustedIssuers.deleteIssuer.mockResolvedValue({
        id: 'oti_1',
        deleted: true,
      } as any);

      const { userEvent } = renderPage(wrapper);

      await screen.findByText('https://acme.okta.com');
      await openRowMenu(userEvent, 'Remove');

      expect(await screen.findByText('https://acme.okta.com will no longer be trusted.')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Remove' }));

      await waitFor(() =>
        expect(fixtures.clerk.organization?.oauthTrustedIssuers.deleteIssuer).toHaveBeenCalledWith('oti_1'),
      );
    });
  });

  describe('routing', () => {
    it('shows the Security tab on the trusted issuers permission alone', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({ data: [], total_count: 0 });

      render(<OrganizationProfile />, { wrapper });

      expect(await screen.findByText('Security')).toBeInTheDocument();
    });

    it('opens the security route on the trusted issuers permission alone', async () => {
      const { wrapper, fixtures } = await createFixtures(
        withSecurityPage({ permissions: [TRUSTED_ISSUERS_PERMISSION] }),
      );
      fixtures.clerk.organization?.getEnterpriseConnections.mockResolvedValue([]);
      fixtures.clerk.organization?.oauthTrustedIssuers.getIssuers.mockResolvedValue({ data: [], total_count: 0 });

      render(
        <VirtualRouter startPath='/organization-security'>
          <OrganizationProfileRoutes contentRef={{ current: null }} />
        </VirtualRouter>,
        { wrapper },
      );

      expect(await screen.findByText(SECTION_TITLE)).toBeInTheDocument();
    });
  });
});
