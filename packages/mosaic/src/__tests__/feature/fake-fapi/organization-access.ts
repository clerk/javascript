import type {
  DirectorySyncGroupJSON,
  DirectorySyncGroupRoleMappingJSON,
  DirectorySyncJSON,
  DirectorySyncProvider,
  DirectorySyncStatusJSON,
  DirectorySyncUserJSON,
  EnterpriseConnectionJSON,
  OrganizationAccessDomainOwnershipJSON,
  OrganizationAccessPolicyJSON,
} from '@clerk/shared/types';
import { http, HttpResponse } from 'msw';

import type { FakeFapiState } from '../fake-fapi';
import { fapiEnterpriseConnection, fapiPage } from '../fapi';
import { envelope, missing } from './shared';

export interface FakeDirectorySyncRecord {
  directory: DirectorySyncJSON;
  groups?: DirectorySyncGroupJSON[];
  mappings?: DirectorySyncGroupRoleMappingJSON[];
  status?: DirectorySyncStatusJSON;
  users?: DirectorySyncUserJSON[];
}

const PROVIDER_TO_DIRECTORY: Record<string, DirectorySyncProvider> = {
  saml_okta: 'okta',
  saml_microsoft: 'entra',
  saml_google: 'google',
};

function findDirectoryEntry(
  state: FakeFapiState,
  idOrConnectionId: string,
): [string, FakeDirectorySyncRecord] | undefined {
  const direct = state.directories[idOrConnectionId];
  if (direct) {
    return [idOrConnectionId, direct];
  }
  return Object.entries(state.directories).find(([, record]) => record.directory.id === idOrConnectionId);
}

function buildCreatedConnection(
  organizationId: string,
  connectionId: string,
  body: URLSearchParams,
  object: 'enterprise_connection' | 'sso_connection' = 'enterprise_connection',
): EnterpriseConnectionJSON {
  const provider = body.get('provider') ?? 'saml_okta';
  const name = body.get('name') ?? 'Enterprise Connection';
  const domains = body.getAll('domains');
  const isOidc = provider.startsWith('oidc_');
  const now = Date.now();

  return fapiEnterpriseConnection({
    object,
    id: connectionId,
    name,
    provider,
    active: false,
    domains,
    organization_id: organizationId,
    saml_connection: isOidc
      ? null
      : {
          id: `saml_${connectionId}`,
          name,
          active: false,
          idp_entity_id: '',
          idp_sso_url: '',
          idp_certificate: '',
          idp_certificate_issued_at: 0,
          idp_certificate_expires_at: 0,
          idp_metadata_url: '',
          idp_metadata: '',
          acs_url: `https://clerk.example.com/v1/saml/acs/${connectionId}`,
          sp_entity_id: `https://clerk.example.com/v1/saml/metadata/${connectionId}`,
          sp_metadata_url: `https://clerk.example.com/v1/saml/metadata/${connectionId}`,
          allow_subdomains: false,
          allow_idp_initiated: false,
          force_authn: false,
        },
    oauth_config: isOidc
      ? {
          id: `oauth_${connectionId}`,
          name,
          client_id: '',
          redirect_uri: `https://clerk.example.com/v1/oauth_callback/${connectionId}`,
          created_at: now,
          updated_at: now,
        }
      : null,
  });
}

function patchConnection(connection: EnterpriseConnectionJSON, body: URLSearchParams): EnterpriseConnectionJSON {
  const next: EnterpriseConnectionJSON = { ...connection };
  if (body.has('name')) {
    next.name = body.get('name') ?? next.name;
  }
  if (body.has('active')) {
    next.active = body.get('active') === 'true';
  }
  if (next.saml_connection) {
    next.saml_connection = {
      ...next.saml_connection,
      active: next.active,
      idp_metadata_url: body.get('saml_idp_metadata_url') ?? next.saml_connection.idp_metadata_url,
      idp_metadata: body.get('saml_idp_metadata') ?? next.saml_connection.idp_metadata,
      idp_sso_url: body.get('saml_idp_sso_url') ?? next.saml_connection.idp_sso_url,
      idp_entity_id: body.get('saml_idp_entity_id') ?? next.saml_connection.idp_entity_id,
    };
  }
  if (next.oauth_config) {
    next.oauth_config = {
      ...next.oauth_config,
      client_id: body.get('oidc_client_id') ?? next.oauth_config.client_id,
      discovery_url: body.get('oidc_discovery_url') ?? next.oauth_config.discovery_url,
      auth_url: body.get('oidc_auth_url') ?? next.oauth_config.auth_url,
      token_url: body.get('oidc_token_url') ?? next.oauth_config.token_url,
      user_info_url: body.get('oidc_user_info_url') ?? next.oauth_config.user_info_url,
    };
  }
  return next;
}

function parsePolicyAuthentication(
  state: FakeFapiState,
  raw: string | null,
): OrganizationAccessPolicyJSON['authentication'] {
  if (!raw) {
    return null;
  }
  const parsed = JSON.parse(raw) as {
    connections?: string[];
    directories?: string[];
    provisioning?: 'jit' | 'directory';
    connection_required?: boolean;
    fallback?: 'blocked' | 'request_access';
  };
  const connections = (parsed.connections ?? []).map(id => {
    const found = state.enterpriseConnections.find(item => item.id === id);
    return {
      id,
      name: found?.name ?? id,
      active: found?.active ?? true,
    };
  });
  const directories = (parsed.directories ?? []).map(id => {
    const found = Object.values(state.directories).find(item => item.directory.id === id);
    return {
      id,
      name: found?.directory.name ?? id,
    };
  });
  return {
    connections,
    directories,
    provisioning: parsed.provisioning ?? (directories.length > 0 ? 'directory' : 'jit'),
    connection_required: parsed.connection_required ?? true,
    fallback: directories.length > 0 ? (parsed.fallback ?? 'blocked') : null,
  };
}

function buildPolicyDomains(
  state: FakeFapiState,
  ownedDomains: Set<string>,
  domains: string[],
  previous?: OrganizationAccessPolicyJSON['domains'],
): OrganizationAccessPolicyJSON['domains'] {
  const prevByName = new Map((previous ?? []).map(item => [item.name.toLowerCase(), item]));
  return domains.map(name => {
    const normalized = name.trim().toLowerCase();
    const existing = prevByName.get(normalized);
    const domainResource = state.organizationDomains.find(item => item.name.toLowerCase() === normalized);
    return {
      name: normalized,
      affiliation_verified: existing?.affiliation_verified ?? false,
      ownership_verified:
        ownedDomains.has(normalized) ||
        Boolean(existing?.ownership_verified) ||
        domainResource?.ownership_verification?.status === 'verified',
    };
  });
}

export function organizationAccessHandlers(state: FakeFapiState, fapiUrl: (path: string) => string) {
  let createdCount = 0;
  const ownedDomains = new Set<string>(
    state.organizationDomains
      .filter(domain => domain.ownership_verification?.status === 'verified')
      .map(domain => domain.name.toLowerCase()),
  );

  return [
    http.get(fapiUrl('/v1/organizations/:organizationId/access_policies'), ({ params, request }) => {
      const url = new URL(request.url);
      const status = url.searchParams.get('status');
      if (status && status !== 'active' && status !== 'draft') {
        return HttpResponse.json(
          {
            errors: [
              {
                code: 'form_param_value_invalid',
                message: 'is invalid',
                long_message: 'status must be active or draft',
                meta: { param_name: 'status' },
              },
            ],
          },
          { status: 422 },
        );
      }

      const orgPolicies = state.accessPolicies.filter(policy => policy.organization_id === params.organizationId);
      const filtered =
        status === 'active'
          ? orgPolicies.filter(policy => policy.status !== 'draft')
          : status === 'draft'
            ? orgPolicies.filter(policy => policy.status === 'draft')
            : orgPolicies;

      const offset = Number(url.searchParams.get('offset') ?? 0);
      const limit = Number(url.searchParams.get('limit') ?? 10);

      return envelope(fapiPage(filtered.slice(offset, offset + limit), filtered.length), null);
    }),

    http.post(fapiUrl('/v1/organizations/:organizationId/access_policies'), async ({ params, request }) => {
      const body = new URLSearchParams(await request.text());
      createdCount += 1;
      const enrollmentMode = (body.get('enrollment_mode') ??
        'invitation_only') as OrganizationAccessPolicyJSON['enrollment_mode'];
      const isSso = enrollmentMode === 'sso';
      const status = (body.get('status') as 'active' | 'draft' | null) ?? 'draft';
      const domains = buildPolicyDomains(state, ownedDomains, body.getAll('domains'));
      if (!isSso && status === 'active' && domains.some(domain => !domain.affiliation_verified)) {
        return HttpResponse.json(
          {
            errors: [
              {
                code: 'access_policy_domain_proof_required',
                message: 'Domain affiliation must be verified before activating this policy.',
                long_message: 'Domain affiliation must be verified before activating this policy.',
              },
            ],
          },
          { status: 422 },
        );
      }
      const now = Date.now();
      const created: OrganizationAccessPolicyJSON = {
        object: 'organization_access_policy',
        id: `policy_created_${createdCount}`,
        organization_id: String(params.organizationId),
        default: false,
        domains,
        enrollment_mode: enrollmentMode,
        status,
        authentication: isSso ? parsePolicyAuthentication(state, body.get('authentication')) : null,
        created_at: now,
        updated_at: now,
      };
      state.accessPolicies = [created, ...state.accessPolicies];
      return envelope(created, null);
    }),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/access_policies/prepare_ownership_verification'),
      async ({ request }) => {
        const body = new URLSearchParams(await request.text());
        const domains = body.getAll('domains');
        const results: OrganizationAccessDomainOwnershipJSON[] = domains.map(domain => {
          const normalized = domain.trim().toLowerCase();
          const verified = ownedDomains.has(normalized);
          return {
            domain: normalized,
            ownership_verified: verified,
            txt_record_name: verified ? null : `_clerk-ownership.${normalized}`,
            txt_record_value: verified ? null : `clerk-domain-verification=${normalized.replace(/\./g, '_')}`,
          };
        });
        return envelope(fapiPage(results, results.length), null);
      },
    ),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/access_policies/attempt_ownership_verification'),
      async ({ request }) => {
        const body = new URLSearchParams(await request.text());
        const domains = body.getAll('domains');
        const results: OrganizationAccessDomainOwnershipJSON[] = domains.map(domain => {
          const normalized = domain.trim().toLowerCase();
          ownedDomains.add(normalized);
          state.accessPolicies = state.accessPolicies.map(policy => ({
            ...policy,
            domains: policy.domains.map(item =>
              item.name.toLowerCase() === normalized ? { ...item, ownership_verified: true } : item,
            ),
          }));
          return {
            domain: normalized,
            ownership_verified: true,
            txt_record_name: null,
            txt_record_value: null,
          };
        });
        return envelope(fapiPage(results, results.length), null);
      },
    ),

    http.get(fapiUrl('/v1/organizations/:organizationId/access_policies/:policyId'), ({ params }) => {
      const policy = state.accessPolicies.find(
        item => item.organization_id === params.organizationId && item.id === params.policyId,
      );
      if (!policy) {
        return missing();
      }
      return envelope(policy, null);
    }),

    http.post(fapiUrl('/v1/organizations/:organizationId/access_policies/:policyId'), async ({ params, request }) => {
      const method = new URL(request.url).searchParams.get('_method');
      if (method !== 'PATCH') {
        return undefined;
      }
      const policy = state.accessPolicies.find(
        item => item.organization_id === params.organizationId && item.id === params.policyId,
      );
      if (!policy) {
        return missing();
      }
      const body = new URLSearchParams(await request.text());
      const enrollmentMode = (body.get('enrollment_mode') ??
        policy.enrollment_mode) as OrganizationAccessPolicyJSON['enrollment_mode'];
      const isSso = enrollmentMode === 'sso';
      const nextDomains = body.has('domains')
        ? buildPolicyDomains(state, ownedDomains, body.getAll('domains'), policy.domains)
        : policy.domains;
      const nextStatus = policy.default
        ? null
        : ((body.get('status') as 'active' | 'draft' | null) ?? policy.status ?? 'draft');
      if (!isSso && !policy.default && nextStatus === 'active') {
        const wasActiveEmail = policy.enrollment_mode !== 'sso' && policy.status === 'active';
        if (!wasActiveEmail && nextDomains.some(domain => !domain.affiliation_verified)) {
          return HttpResponse.json(
            {
              errors: [
                {
                  code: 'access_policy_domain_proof_required',
                  message: 'Domain affiliation must be verified before activating this policy.',
                  long_message: 'Domain affiliation must be verified before activating this policy.',
                },
              ],
            },
            { status: 422 },
          );
        }
        if (
          wasActiveEmail &&
          policy.domains.some(domain => domain.affiliation_verified) &&
          !nextDomains.some(domain => domain.affiliation_verified)
        ) {
          return HttpResponse.json(
            {
              errors: [
                {
                  code: 'access_policy_domain_proof_required',
                  message: 'Keep at least one verified domain on an active policy.',
                  long_message: 'Keep at least one verified domain on an active policy.',
                },
              ],
            },
            { status: 422 },
          );
        }
      }
      const updated: OrganizationAccessPolicyJSON = {
        ...policy,
        domains: nextDomains,
        enrollment_mode: enrollmentMode,
        status: nextStatus,
        authentication: isSso
          ? body.has('authentication')
            ? parsePolicyAuthentication(state, body.get('authentication'))
            : policy.authentication
          : null,
        updated_at: Date.now(),
      };
      state.accessPolicies = state.accessPolicies.map(item => (item.id === updated.id ? updated : item));
      return envelope(updated, null);
    }),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/access_policies/:policyId/prepare_affiliation_verification'),
      async ({ params, request }) => {
        const policy = state.accessPolicies.find(
          item => item.organization_id === params.organizationId && item.id === params.policyId,
        );
        if (!policy) {
          return missing();
        }
        await request.text();
        return envelope(policy, null);
      },
    ),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/access_policies/:policyId/attempt_affiliation_verification'),
      async ({ params, request }) => {
        const policy = state.accessPolicies.find(
          item => item.organization_id === params.organizationId && item.id === params.policyId,
        );
        if (!policy) {
          return missing();
        }
        const body = new URLSearchParams(await request.text());
        const domain = (body.get('domain') ?? '').trim().toLowerCase();
        const code = body.get('code') ?? '';
        if (code !== '424242') {
          return HttpResponse.json(
            {
              errors: [
                {
                  code: 'form_code_incorrect',
                  message: 'Incorrect code',
                  long_message: 'Incorrect code. Please check the code and try again.',
                  meta: { param_name: 'code' },
                },
              ],
            },
            { status: 422 },
          );
        }
        const updated: OrganizationAccessPolicyJSON = {
          ...policy,
          domains: policy.domains.map(item =>
            item.name.toLowerCase() === domain ? { ...item, affiliation_verified: true } : item,
          ),
          updated_at: Date.now(),
        };
        state.accessPolicies = state.accessPolicies.map(item => (item.id === updated.id ? updated : item));
        return envelope(updated, null);
      },
    ),

    http.get(fapiUrl('/v1/organizations/:organizationId/domains'), ({ params }) => {
      const domains = state.organizationDomains.filter(domain => domain.organization_id === params.organizationId);
      return envelope(fapiPage(domains, domains.length), null);
    }),

    http.post(fapiUrl('/v1/organizations/:organizationId/enterprise_connections'), async ({ params, request }) => {
      const body = new URLSearchParams(await request.text());
      createdCount += 1;
      const connection = buildCreatedConnection(String(params.organizationId), `ent_created_${createdCount}`, body);
      state.enterpriseConnections = [...state.enterpriseConnections, connection];
      return envelope(connection, null);
    }),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId'),
      async ({ params, request }) => {
        const method = new URL(request.url).searchParams.get('_method');
        const connectionId = String(params.connectionId);
        const connection = state.enterpriseConnections.find(item => item.id === connectionId);
        if (!connection) {
          return missing();
        }
        if (method === 'DELETE') {
          state.enterpriseConnections = state.enterpriseConnections.filter(item => item.id !== connectionId);
          delete state.directories[connectionId];
          return envelope({ object: 'enterprise_connection', id: connectionId, deleted: true }, null);
        }
        if (method !== 'PATCH') {
          return undefined;
        }
        const updated = patchConnection(connection, new URLSearchParams(await request.text()));
        state.enterpriseConnections = state.enterpriseConnections.map(item =>
          item.id === updated.id ? updated : item,
        );
        return envelope(updated, null);
      },
    ),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId/test_runs'),
      ({ params }) =>
        envelope(
          { url: `https://clerk.example.com/v1/enterprise_connections/${String(params.connectionId)}/test` },
          null,
        ),
    ),

    http.get(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId/test_runs'),
      ({ params }) => {
        const runs = state.enterpriseTestRuns[String(params.connectionId)] ?? [];
        return envelope(fapiPage(runs, runs.length), null);
      },
    ),

    http.get(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId/directory'),
      ({ params }) => {
        const record = state.directories[String(params.connectionId)];
        if (!record) {
          return missing();
        }
        return envelope({ ...record.directory, api_key: null }, null);
      },
    ),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId/directory'),
      async ({ params, request }) => {
        const connectionId = String(params.connectionId);
        const method = new URL(request.url).searchParams.get('_method');
        const body = new URLSearchParams(await request.text());

        if (method === 'DELETE') {
          const record = state.directories[connectionId];
          if (!record) {
            return missing();
          }
          delete state.directories[connectionId];
          return envelope({ object: 'directory', id: record.directory.id, deleted: true }, null);
        }

        if (method === 'PATCH') {
          const record = state.directories[connectionId];
          if (!record) {
            return missing();
          }
          const updated: DirectorySyncJSON = {
            ...record.directory,
            enabled: body.has('enabled') ? body.get('enabled') === 'true' : record.directory.enabled,
            group_role_mapping_enabled: body.has('group_role_mapping_enabled')
              ? body.get('group_role_mapping_enabled') === 'true'
              : record.directory.group_role_mapping_enabled,
            updated_at: Date.now(),
          };
          state.directories[connectionId] = { ...record, directory: updated };
          return envelope({ ...updated, api_key: null }, null);
        }

        const connection = state.enterpriseConnections.find(item => item.id === connectionId);
        if (!connection) {
          return missing();
        }
        createdCount += 1;
        const provider = PROVIDER_TO_DIRECTORY[connection.provider] ?? 'custom';
        const now = Date.now();
        const created: DirectorySyncJSON = {
          object: 'directory',
          id: `dir_created_${createdCount}`,
          name: body.get('name') || connection.name,
          enterprise_connection_id: connectionId,
          endpoint_url: `https://scim.clerk.example.com/v2/${connectionId}`,
          provider,
          enabled: false,
          group_role_mapping_enabled: false,
          attribute_mapping: {},
          credentials_configured: provider === 'google' ? false : null,
          api_key: provider === 'google' ? null : `scim_token_${createdCount}`,
          created_at: now,
          updated_at: now,
        };
        const existing = state.directories[connectionId];
        state.directories[connectionId] = {
          ...existing,
          directory: created,
        };
        return envelope(created, null);
      },
    ),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId/directory/rotate_api_key'),
      ({ params }) => {
        const record = state.directories[String(params.connectionId)];
        if (!record) {
          return missing();
        }
        createdCount += 1;
        const rotated: DirectorySyncJSON = {
          ...record.directory,
          api_key: `scim_rotated_${createdCount}`,
          updated_at: Date.now(),
        };
        state.directories[String(params.connectionId)] = { ...record, directory: rotated };
        return envelope(rotated, null);
      },
    ),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId/directory/credentials'),
      ({ params }) => {
        const connectionId = String(params.connectionId);
        const record = state.directories[connectionId];
        if (!record) {
          return missing();
        }
        const updated: DirectorySyncJSON = {
          ...record.directory,
          credentials_configured: true,
          updated_at: Date.now(),
        };
        state.directories[connectionId] = { ...record, directory: updated };
        return envelope(updated, null);
      },
    ),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId/directory/sync'),
      ({ params }) => {
        const record = state.directories[String(params.connectionId)];
        if (!record) {
          return missing();
        }
        return envelope({}, null);
      },
    ),

    http.get(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId/directory/sync_status'),
      ({ params }) => {
        const record = state.directories[String(params.connectionId)];
        if (!record) {
          return missing();
        }
        return envelope(
          record.status ?? {
            last_synced_at: null,
            last_sync_status: null,
            last_sync_error: null,
            last_sync_changed_user_count: null,
          },
          null,
        );
      },
    ),

    http.get(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId/directory/groups'),
      ({ params }) => {
        const groups = state.directories[String(params.connectionId)]?.groups ?? [];
        return envelope(
          {
            data: groups,
            cursor: { starting_after: null, ending_before: null, has_next_page: false },
          },
          null,
        );
      },
    ),

    http.get(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId/directory/group_role_mappings'),
      ({ params }) => {
        const mappings = state.directories[String(params.connectionId)]?.mappings ?? [];
        return envelope({ data: mappings, total_count: mappings.length, default_role: state.roles[0] ?? null }, null);
      },
    ),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId/directory/group_role_mappings'),
      async ({ params, request }) => {
        if (new URL(request.url).searchParams.get('_method') !== 'PUT') {
          return undefined;
        }
        const connectionId = String(params.connectionId);
        const record = state.directories[connectionId];
        if (!record) {
          return missing();
        }
        const body = new URLSearchParams(await request.text());
        const rawMappings = JSON.parse(body.get('mappings') ?? '[]') as Array<{
          directory_group_id: string;
          role: string;
        }>;
        const now = Date.now();
        const mappings: DirectorySyncGroupRoleMappingJSON[] = rawMappings.map((entry, index) => {
          const group = record.groups?.find(g => g.id === entry.directory_group_id);
          const role = state.roles.find(r => r.key === entry.role) ?? null;
          return {
            object: 'directory_group_role_mapping',
            id: `map_${index + 1}`,
            directory_id: record.directory.id,
            directory_group_id: entry.directory_group_id,
            directory_group_display_name: group?.display_name ?? entry.directory_group_id,
            role,
            precedence: index + 1,
            created_at: now,
            updated_at: now,
          };
        });
        state.directories[connectionId] = { ...record, mappings };
        return envelope({ data: mappings, total_count: mappings.length, default_role: state.roles[0] ?? null }, null);
      },
    ),

    http.get(fapiUrl('/v1/organizations/:organizationId/sso_connections'), ({ params, request }) => {
      const url = new URL(request.url);
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const limit = Number(url.searchParams.get('limit') ?? 10);
      const orgConnections = state.enterpriseConnections
        .filter(item => !item.organization_id || item.organization_id === params.organizationId)
        .map(item => ({ ...item, object: 'sso_connection' as const }));
      return envelope(fapiPage(orgConnections.slice(offset, offset + limit), orgConnections.length), null);
    }),

    http.post(fapiUrl('/v1/organizations/:organizationId/sso_connections'), async ({ params, request }) => {
      const body = new URLSearchParams(await request.text());
      if (body.getAll('domains').length > 0) {
        return HttpResponse.json(
          {
            errors: [
              {
                code: 'form_param_unknown',
                message: 'is not a valid parameter for this request',
                long_message: 'domains is not a valid parameter for this request.',
                meta: { param_name: 'domains' },
              },
            ],
          },
          { status: 422 },
        );
      }
      createdCount += 1;
      const connection = buildCreatedConnection(
        String(params.organizationId),
        `ent_created_${createdCount}`,
        body,
        'sso_connection',
      );
      state.enterpriseConnections = [...state.enterpriseConnections, connection];
      return envelope(connection, null);
    }),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/sso_connections/:connectionId'),
      async ({ params, request }) => {
        const method = new URL(request.url).searchParams.get('_method');
        const connectionId = String(params.connectionId);
        const connection = state.enterpriseConnections.find(item => item.id === connectionId);
        if (!connection) {
          return missing();
        }
        if (method === 'DELETE') {
          state.enterpriseConnections = state.enterpriseConnections.filter(item => item.id !== connectionId);
          return envelope({ object: 'sso_connection', id: connectionId, deleted: true }, null);
        }
        if (method !== 'PATCH') {
          return undefined;
        }
        const body = new URLSearchParams(await request.text());
        if (body.getAll('domains').length > 0) {
          return HttpResponse.json(
            {
              errors: [
                {
                  code: 'form_param_unknown',
                  message: 'is not a valid parameter for this request',
                  long_message: 'domains is not a valid parameter for this request.',
                  meta: { param_name: 'domains' },
                },
              ],
            },
            { status: 422 },
          );
        }
        const updated = { ...patchConnection(connection, body), object: 'sso_connection' as const };
        state.enterpriseConnections = state.enterpriseConnections.map(item =>
          item.id === updated.id ? updated : item,
        );
        return envelope(updated, null);
      },
    ),

    http.post(fapiUrl('/v1/organizations/:organizationId/sso_connections/:connectionId/test_runs'), ({ params }) =>
      envelope({ url: `https://clerk.example.com/v1/sso_connections/${String(params.connectionId)}/test` }, null),
    ),

    http.get(fapiUrl('/v1/organizations/:organizationId/sso_connections/:connectionId/test_runs'), ({ params }) => {
      const runs = state.enterpriseTestRuns[String(params.connectionId)] ?? [];
      return envelope(fapiPage(runs, runs.length), null);
    }),

    http.get(fapiUrl('/v1/organizations/:organizationId/directories'), ({ params, request }) => {
      const url = new URL(request.url);
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const limit = Number(url.searchParams.get('limit') ?? 10);
      const orgDirectories = Object.values(state.directories)
        .map(record => record.directory)
        .filter(directory => !directory.organization_id || directory.organization_id === params.organizationId)
        .map(directory => ({ ...directory, api_key: null }));
      return envelope(fapiPage(orgDirectories.slice(offset, offset + limit), orgDirectories.length), null);
    }),

    http.post(fapiUrl('/v1/organizations/:organizationId/directories'), async ({ params, request }) => {
      const body = new URLSearchParams(await request.text());
      const provider = (body.get('provider') ?? 'custom') as DirectorySyncProvider;
      createdCount += 1;
      const directoryId = `dir_created_${createdCount}`;
      const now = Date.now();
      const created: DirectorySyncJSON = {
        object: 'directory',
        id: directoryId,
        name: body.get('name') || provider,
        organization_id: String(params.organizationId),
        sso_connection_id: null,
        endpoint_url: `https://scim.clerk.example.com/v2/${directoryId}`,
        provider,
        enabled: false,
        paused: false,
        group_role_mapping_enabled: false,
        attribute_mapping: {},
        credentials_configured: provider === 'google' ? false : null,
        api_key: provider === 'google' ? null : `scim_token_${createdCount}`,
        created_at: now,
        updated_at: now,
      };
      state.directories[directoryId] = { directory: created };
      return envelope(created, null);
    }),

    http.get(fapiUrl('/v1/organizations/:organizationId/directories/:directoryId'), ({ params }) => {
      const found = findDirectoryEntry(state, String(params.directoryId));
      if (!found) {
        return missing();
      }
      return envelope({ ...found[1].directory, api_key: null }, null);
    }),

    http.post(fapiUrl('/v1/organizations/:organizationId/directories/:directoryId'), async ({ params, request }) => {
      const found = findDirectoryEntry(state, String(params.directoryId));
      if (!found) {
        return missing();
      }
      const [key, record] = found;
      const method = new URL(request.url).searchParams.get('_method');
      if (method === 'DELETE') {
        delete state.directories[key];
        return envelope({ object: 'directory', id: record.directory.id, deleted: true }, null);
      }
      if (method !== 'PATCH') {
        return undefined;
      }
      const body = new URLSearchParams(await request.text());
      const updated: DirectorySyncJSON = {
        ...record.directory,
        name: body.has('name') ? (body.get('name') ?? record.directory.name) : record.directory.name,
        enabled: body.has('enabled') ? body.get('enabled') === 'true' : record.directory.enabled,
        group_role_mapping_enabled: body.has('group_role_mapping_enabled')
          ? body.get('group_role_mapping_enabled') === 'true'
          : record.directory.group_role_mapping_enabled,
        updated_at: Date.now(),
      };
      state.directories[key] = { ...record, directory: updated };
      return envelope({ ...updated, api_key: null }, null);
    }),

    http.post(fapiUrl('/v1/organizations/:organizationId/directories/:directoryId/rotate_api_key'), ({ params }) => {
      const found = findDirectoryEntry(state, String(params.directoryId));
      if (!found) {
        return missing();
      }
      const [key, record] = found;
      createdCount += 1;
      const rotated: DirectorySyncJSON = {
        ...record.directory,
        api_key: `scim_rotated_${createdCount}`,
        updated_at: Date.now(),
      };
      state.directories[key] = { ...record, directory: rotated };
      return envelope(rotated, null);
    }),

    http.post(fapiUrl('/v1/organizations/:organizationId/directories/:directoryId/credentials'), ({ params }) => {
      const found = findDirectoryEntry(state, String(params.directoryId));
      if (!found) {
        return missing();
      }
      const [key, record] = found;
      const updated: DirectorySyncJSON = {
        ...record.directory,
        credentials_configured: true,
        updated_at: Date.now(),
      };
      state.directories[key] = { ...record, directory: updated };
      return envelope(updated, null);
    }),

    http.post(fapiUrl('/v1/organizations/:organizationId/directories/:directoryId/sync'), ({ params }) => {
      const found = findDirectoryEntry(state, String(params.directoryId));
      if (!found) {
        return missing();
      }
      return envelope({}, null);
    }),

    http.get(fapiUrl('/v1/organizations/:organizationId/directories/:directoryId/sync_status'), ({ params }) => {
      const found = findDirectoryEntry(state, String(params.directoryId));
      if (!found) {
        return missing();
      }
      return envelope(
        found[1].status ?? {
          last_synced_at: null,
          last_sync_status: null,
          last_sync_error: null,
          last_sync_changed_user_count: null,
        },
        null,
      );
    }),

    http.get(fapiUrl('/v1/organizations/:organizationId/directories/:directoryId/groups'), ({ params }) => {
      const found = findDirectoryEntry(state, String(params.directoryId));
      const groups = found?.[1].groups ?? [];
      return envelope(
        {
          data: groups,
          cursor: { starting_after: null, ending_before: null, has_next_page: false },
        },
        null,
      );
    }),

    http.get(
      fapiUrl('/v1/organizations/:organizationId/directories/:directoryId/group_role_mappings'),
      ({ params }) => {
        const found = findDirectoryEntry(state, String(params.directoryId));
        const mappings = found?.[1].mappings ?? [];
        return envelope({ data: mappings, total_count: mappings.length, default_role: state.roles[0] ?? null }, null);
      },
    ),

    http.post(
      fapiUrl('/v1/organizations/:organizationId/directories/:directoryId/group_role_mappings'),
      async ({ params, request }) => {
        if (new URL(request.url).searchParams.get('_method') !== 'PUT') {
          return undefined;
        }
        const found = findDirectoryEntry(state, String(params.directoryId));
        if (!found) {
          return missing();
        }
        const [key, record] = found;
        const body = new URLSearchParams(await request.text());
        const rawMappings = JSON.parse(body.get('mappings') ?? '[]') as Array<{
          directory_group_id: string;
          role: string;
        }>;
        const now = Date.now();
        const mappings: DirectorySyncGroupRoleMappingJSON[] = rawMappings.map((entry, index) => {
          const group = record.groups?.find(g => g.id === entry.directory_group_id);
          const role = state.roles.find(r => r.key === entry.role) ?? null;
          return {
            object: 'directory_group_role_mapping',
            id: `map_${index + 1}`,
            directory_id: record.directory.id,
            directory_group_id: entry.directory_group_id,
            directory_group_display_name: group?.display_name ?? entry.directory_group_id,
            role,
            precedence: index + 1,
            created_at: now,
            updated_at: now,
          };
        });
        state.directories[key] = { ...record, mappings };
        return envelope({ data: mappings, total_count: mappings.length, default_role: state.roles[0] ?? null }, null);
      },
    ),

    http.get(fapiUrl('/v1/organizations/:organizationId/directories/:directoryId/users'), ({ params }) => {
      const found = findDirectoryEntry(state, String(params.directoryId));
      const users = found?.[1].users ?? [];
      return envelope(fapiPage(users, users.length), null);
    }),

    http.get(
      fapiUrl('/v1/organizations/:organizationId/enterprise_connections/:connectionId/directory/users'),
      ({ params }) => {
        const users = state.directories[String(params.connectionId)]?.users ?? [];
        return envelope(fapiPage(users, users.length), null);
      },
    ),
  ];
}
