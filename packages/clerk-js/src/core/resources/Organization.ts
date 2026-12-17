import type {
  AddMemberParams,
  ClerkPaginatedResponse,
  ClerkResourceReloadParams,
  CreateDirectorySyncParams,
  CreateOrganizationDirectoryParams,
  CreateOrganizationDomainParams,
  CreateOrganizationEnterpriseConnectionParams,
  CreateOrganizationParams,
  CreateOrganizationSSOConnectionParams,
  DeletedObjectJSON,
  DeletedObjectResource,
  DirectorySyncJSON,
  DirectorySyncResource,
  EnterpriseConnectionJSON,
  EnterpriseConnectionResource,
  EnterpriseConnectionTestRunInitJSON,
  EnterpriseConnectionTestRunInitResource,
  EnterpriseConnectionTestRunJSON,
  EnterpriseConnectionTestRunResource,
  EnterpriseConnectionTestRunsPaginatedJSON,
  GetDomainsParams,
  GetEnterpriseConnectionsParams,
  GetEnterpriseConnectionTestRunsParams,
  GetInvitationsParams,
  GetMembershipRequestParams,
  GetMemberships,
  GetOrganizationDirectoriesParams,
  GetOrganizationSSOConnectionsParams,
  GetRolesParams,
  InviteMemberParams,
  InviteMembersParams,
  OrganizationAccessPolicyJSON,
  OrganizationDomainJSON,
  OrganizationDomainResource,
  OrganizationDomainsBulkOwnershipVerificationJSON,
  OrganizationDomainsBulkOwnershipVerificationResource,
  OrganizationInvitationJSON,
  OrganizationInvitationResource,
  OrganizationJSON,
  OrganizationJSONSnapshot,
  OrganizationMembershipJSON,
  OrganizationMembershipRequestJSON,
  OrganizationMembershipRequestResource,
  OrganizationResource,
  RoleJSON,
  SetOrganizationLogoParams,
  SSOBypassAllowlistResource,
  UpdateMembershipParams,
  UpdateOrganizationEnterpriseConnectionParams,
  UpdateOrganizationParams,
  UpdateOrganizationSSOConnectionParams,
} from '@clerk/shared/types';

import { convertPageToOffsetSearchParams } from '../../utils/convertPageToOffsetSearchParams';
import { unixEpochToDate } from '../../utils/date';
import { toEnterpriseConnectionBody } from '../../utils/enterpriseConnection';
import { addPaymentMethod, getPaymentMethods, initializePaymentMethod } from '../modules/billing';
import {
  BaseResource,
  DeletedObject,
  DirectorySync,
  EnterpriseConnection,
  EnterpriseConnectionTestRun,
  OrganizationInvitation,
  OrganizationMembership,
} from './internal';
import { OrganizationAccessPolicy } from './OrganizationAccessPolicy';
import { OrganizationDomain } from './OrganizationDomain';
import { OrganizationMembershipRequest } from './OrganizationMembershipRequest';
import { Role } from './Role';
import { SSOBypassAllowlist } from './SSOBypassAllowlist';

export class Organization extends BaseResource implements OrganizationResource {
  pathRoot = '/organizations';

  ssoBypassAllowlist: SSOBypassAllowlistResource = new SSOBypassAllowlist(this);

  id!: string;
  name!: string;
  slug!: string;
  imageUrl!: string;
  hasImage!: boolean;
  publicMetadata: OrganizationPublicMetadata = {};
  adminDeleteEnabled!: boolean;
  createdAt!: Date;
  updatedAt!: Date;
  membersCount = 0;
  pendingInvitationsCount = 0;
  maxAllowedMemberships!: number;
  selfServeSSOEnabled = false;
  selfServeDirectorySyncEnabled = false;
  exclusiveMembership = false;

  constructor(data: OrganizationJSON | OrganizationJSONSnapshot) {
    super();
    this.fromJSON(data);
  }

  static async create(params: CreateOrganizationParams): Promise<OrganizationResource> {
    const json = (
      await BaseResource._fetch<OrganizationJSON>({
        path: '/organizations',
        method: 'POST',
        body: params as any,
      })
    )?.response as unknown as OrganizationJSON;

    return new Organization(json);
  }

  static async get(organizationId: string): Promise<OrganizationResource> {
    const json = (
      await BaseResource._fetch<OrganizationJSON>({
        path: `/organizations/${organizationId}`,
        method: 'GET',
      })
    )?.response as unknown as OrganizationJSON;

    return new Organization(json);
  }

  update = async (params: UpdateOrganizationParams): Promise<OrganizationResource> => {
    return this._basePatch({
      body: params,
    });
  };

  getRoles = async (getRolesParams?: GetRolesParams) => {
    return await BaseResource._fetch({
      path: `/organizations/${this.id}/roles`,
      method: 'GET',
      search: convertPageToOffsetSearchParams(getRolesParams),
    }).then(res => {
      const {
        data: roles,
        total_count,
        has_role_set_migration,
      } = res?.response as unknown as ClerkPaginatedResponse<RoleJSON> & { has_role_set_migration?: boolean };

      return {
        data: roles.map(role => new Role(role)),
        total_count,
        has_role_set_migration,
      };
    });
  };

  getDomains = async (
    getDomainParams?: GetDomainsParams,
  ): Promise<ClerkPaginatedResponse<OrganizationDomainResource>> => {
    const { enrollmentMode, ...rest } = getDomainParams || {};
    const search = convertPageToOffsetSearchParams(rest);
    if (enrollmentMode) {
      search.set('enrollment_mode', enrollmentMode);
    }

    return await BaseResource._fetch({
      path: `/organizations/${this.id}/domains`,
      method: 'GET',
      search,
    }).then(res => {
      const { data: invites, total_count } = res?.response as unknown as ClerkPaginatedResponse<OrganizationDomainJSON>;

      return {
        total_count,
        data: invites.map(domain => new OrganizationDomain(domain)),
      };
    });
  };

  getDomain = async ({ domainId }: { domainId: string }): Promise<OrganizationDomainResource> => {
    const json = (
      await BaseResource._fetch<OrganizationDomainJSON>({
        path: `/organizations/${this.id}/domains/${domainId}`,
        method: 'GET',
      })
    )?.response as unknown as OrganizationDomainJSON;
    return new OrganizationDomain(json);
  };

  getAccessPolicies: OrganizationResource['getAccessPolicies'] = async params => {
    const payload = (
      await BaseResource._fetch(
        {
          path: `/organizations/${encodeURIComponent(this.id)}/access_policies`,
          method: 'GET',
          search: convertPageToOffsetSearchParams(params),
        },
        { forceUpdateClient: true },
      )
    )?.response as unknown as ClerkPaginatedResponse<OrganizationAccessPolicyJSON> | undefined;

    return {
      data: (payload?.data ?? []).map(policy => new OrganizationAccessPolicy(policy)),
      total_count: payload?.total_count ?? 0,
    };
  };

  getAccessPolicy: OrganizationResource['getAccessPolicy'] = async ({ policyId }) => {
    const json = (
      await BaseResource._fetch<OrganizationAccessPolicyJSON>({
        path: `/organizations/${encodeURIComponent(this.id)}/access_policies/${encodeURIComponent(policyId)}`,
        method: 'GET',
      })
    )?.response as OrganizationAccessPolicyJSON;

    return new OrganizationAccessPolicy(json);
  };

  createAccessPolicy: OrganizationResource['createAccessPolicy'] = params =>
    OrganizationAccessPolicy.create(this.id, params);

  prepareAccessPolicyOwnershipVerification: OrganizationResource['prepareAccessPolicyOwnershipVerification'] = ({
    domains,
  }) => OrganizationAccessPolicy.ownershipVerification(this.id, 'prepare_ownership_verification', domains);

  attemptAccessPolicyOwnershipVerification: OrganizationResource['attemptAccessPolicyOwnershipVerification'] = ({
    domains,
  }) => OrganizationAccessPolicy.ownershipVerification(this.id, 'attempt_ownership_verification', domains);

  getEnterpriseConnections = async (
    params?: GetEnterpriseConnectionsParams,
  ): Promise<EnterpriseConnectionResource[]> => {
    const { withOrganizationAccountLinking } = params || {};

    const json = (
      await BaseResource._fetch({
        path: `/organizations/${this.id}/enterprise_connections`,
        method: 'GET',
        ...(withOrganizationAccountLinking !== undefined
          ? {
              search: {
                with_organization_account_linking: String(withOrganizationAccountLinking),
              },
            }
          : {}),
      })
    )?.response as unknown as EnterpriseConnectionJSON[];

    return (json || []).map(connection => new EnterpriseConnection(connection));
  };

  createEnterpriseConnection = async (
    params: CreateOrganizationEnterpriseConnectionParams,
  ): Promise<EnterpriseConnectionResource> => {
    const json = (
      await BaseResource._fetch<EnterpriseConnectionJSON>({
        path: `/organizations/${this.id}/enterprise_connections`,
        method: 'POST',
        body: toEnterpriseConnectionBody(params, { omitOrganizationId: true }) as any,
      })
    )?.response as unknown as EnterpriseConnectionJSON;

    return new EnterpriseConnection(json);
  };

  updateEnterpriseConnection = async (
    enterpriseConnectionId: string,
    params: UpdateOrganizationEnterpriseConnectionParams,
  ): Promise<EnterpriseConnectionResource> => {
    const json = (
      await BaseResource._fetch<EnterpriseConnectionJSON>({
        path: `/organizations/${this.id}/enterprise_connections/${enterpriseConnectionId}`,
        method: 'PATCH',
        body: toEnterpriseConnectionBody(params, { omitOrganizationId: true }) as any,
      })
    )?.response as unknown as EnterpriseConnectionJSON;

    return new EnterpriseConnection(json);
  };

  deleteEnterpriseConnection = async (enterpriseConnectionId: string): Promise<DeletedObjectResource> => {
    const json = (
      await BaseResource._fetch<DeletedObjectJSON>({
        path: `/organizations/${this.id}/enterprise_connections/${enterpriseConnectionId}`,
        method: 'DELETE',
      })
    )?.response as unknown as DeletedObjectJSON;

    return new DeletedObject(json);
  };

  createEnterpriseConnectionTestRun = async (
    enterpriseConnectionId: string,
  ): Promise<EnterpriseConnectionTestRunInitResource> => {
    const json = (
      await BaseResource._fetch({
        path: `/organizations/${this.id}/enterprise_connections/${enterpriseConnectionId}/test_runs`,
        method: 'POST',
      })
    )?.response as unknown as EnterpriseConnectionTestRunInitJSON;

    return { url: json.url };
  };

  getEnterpriseConnectionTestRuns = async (
    enterpriseConnectionId: string,
    params?: GetEnterpriseConnectionTestRunsParams,
  ): Promise<ClerkPaginatedResponse<EnterpriseConnectionTestRunResource>> => {
    const { status, ...rest } = params || {};
    const search = convertPageToOffsetSearchParams(rest);
    if (status?.length) {
      for (const s of status) {
        search.append('status', s);
      }
    }

    const res = await BaseResource._fetch({
      path: `/organizations/${this.id}/enterprise_connections/${enterpriseConnectionId}/test_runs`,
      method: 'GET',
      search,
    });

    const payload = res?.response as unknown as EnterpriseConnectionTestRunsPaginatedJSON | undefined;

    return {
      total_count: payload?.total_count ?? 0,
      data: (payload?.data ?? []).map((row: EnterpriseConnectionTestRunJSON) => new EnterpriseConnectionTestRun(row)),
    };
  };

  getSSOConnections = async (
    params?: GetOrganizationSSOConnectionsParams,
  ): Promise<ClerkPaginatedResponse<EnterpriseConnectionResource>> => {
    const res = await BaseResource._fetch({
      path: `/organizations/${encodeURIComponent(this.id)}/sso_connections`,
      method: 'GET',
      search: convertPageToOffsetSearchParams(params),
    });

    const payload = res?.response as unknown as ClerkPaginatedResponse<EnterpriseConnectionJSON> | undefined;

    return {
      total_count: payload?.total_count ?? 0,
      data: (payload?.data ?? []).map(connection => new EnterpriseConnection(connection)),
    };
  };

  createSSOConnection = async (
    params: CreateOrganizationSSOConnectionParams,
  ): Promise<EnterpriseConnectionResource> => {
    const json = (
      await BaseResource._fetch<EnterpriseConnectionJSON>({
        path: `/organizations/${encodeURIComponent(this.id)}/sso_connections`,
        method: 'POST',
        body: toEnterpriseConnectionBody(params, { omitOrganizationId: true, omitDomains: true }) as any,
      })
    )?.response as unknown as EnterpriseConnectionJSON;

    return new EnterpriseConnection(json);
  };

  updateSSOConnection = async (
    ssoConnectionId: string,
    params: UpdateOrganizationSSOConnectionParams,
  ): Promise<EnterpriseConnectionResource> => {
    const json = (
      await BaseResource._fetch<EnterpriseConnectionJSON>({
        path: `/organizations/${encodeURIComponent(this.id)}/sso_connections/${encodeURIComponent(ssoConnectionId)}`,
        method: 'PATCH',
        body: toEnterpriseConnectionBody(params, { omitOrganizationId: true, omitDomains: true }) as any,
      })
    )?.response as unknown as EnterpriseConnectionJSON;

    return new EnterpriseConnection(json);
  };

  deleteSSOConnection = async (ssoConnectionId: string): Promise<DeletedObjectResource> => {
    const json = (
      await BaseResource._fetch<DeletedObjectJSON>({
        path: `/organizations/${encodeURIComponent(this.id)}/sso_connections/${encodeURIComponent(ssoConnectionId)}`,
        method: 'DELETE',
      })
    )?.response as unknown as DeletedObjectJSON;

    return new DeletedObject(json);
  };

  createSSOConnectionTestRun = async (ssoConnectionId: string): Promise<EnterpriseConnectionTestRunInitResource> => {
    const json = (
      await BaseResource._fetch({
        path: `/organizations/${encodeURIComponent(this.id)}/sso_connections/${encodeURIComponent(ssoConnectionId)}/test_runs`,
        method: 'POST',
      })
    )?.response as unknown as EnterpriseConnectionTestRunInitJSON;

    return { url: json.url };
  };

  getSSOConnectionTestRuns = async (
    ssoConnectionId: string,
    params?: GetEnterpriseConnectionTestRunsParams,
  ): Promise<ClerkPaginatedResponse<EnterpriseConnectionTestRunResource>> => {
    const { status, ...rest } = params || {};
    const search = convertPageToOffsetSearchParams(rest);
    if (status?.length) {
      for (const s of status) {
        search.append('status', s);
      }
    }

    const res = await BaseResource._fetch({
      path: `/organizations/${encodeURIComponent(this.id)}/sso_connections/${encodeURIComponent(ssoConnectionId)}/test_runs`,
      method: 'GET',
      search,
    });

    const payload = res?.response as unknown as EnterpriseConnectionTestRunsPaginatedJSON | undefined;

    return {
      total_count: payload?.total_count ?? 0,
      data: (payload?.data ?? []).map((row: EnterpriseConnectionTestRunJSON) => new EnterpriseConnectionTestRun(row)),
    };
  };

  getDirectories = async (
    params?: GetOrganizationDirectoriesParams,
  ): Promise<ClerkPaginatedResponse<DirectorySyncResource>> => {
    const res = await BaseResource._fetch({
      path: `/organizations/${encodeURIComponent(this.id)}/directories`,
      method: 'GET',
      search: convertPageToOffsetSearchParams(params),
    });

    const payload = res?.response as unknown as ClerkPaginatedResponse<DirectorySyncJSON> | undefined;

    return {
      total_count: payload?.total_count ?? 0,
      data: (payload?.data ?? []).map(directory => new DirectorySync(directory, this.id, { routeByDirectoryId: true })),
    };
  };

  getDirectory = async (directoryId: string): Promise<DirectorySyncResource> => {
    const json = (
      await BaseResource._fetch<DirectorySyncJSON>({
        path: `/organizations/${encodeURIComponent(this.id)}/directories/${encodeURIComponent(directoryId)}`,
        method: 'GET',
      })
    )?.response as unknown as DirectorySyncJSON;

    return new DirectorySync(json, this.id, { routeByDirectoryId: true });
  };

  createDirectory = async (params: CreateOrganizationDirectoryParams): Promise<DirectorySyncResource> => {
    const json = (
      await BaseResource._fetch<DirectorySyncJSON>({
        path: `/organizations/${encodeURIComponent(this.id)}/directories`,
        method: 'POST',
        body: {
          provider: params.provider,
          ...(params.name !== undefined ? { name: params.name } : {}),
        } as any,
      })
    )?.response as unknown as DirectorySyncJSON;

    return new DirectorySync(json, this.id, { routeByDirectoryId: true });
  };

  getDirectorySync = async (enterpriseConnectionId: string): Promise<DirectorySyncResource> => {
    const json = (
      await BaseResource._fetch<DirectorySyncJSON>({
        path: `/organizations/${this.id}/enterprise_connections/${enterpriseConnectionId}/directory`,
        method: 'GET',
      })
    )?.response as unknown as DirectorySyncJSON;

    return new DirectorySync(json, this.id);
  };

  createDirectorySync = async (
    enterpriseConnectionId: string,
    params?: CreateDirectorySyncParams,
  ): Promise<DirectorySyncResource> => {
    const json = (
      await BaseResource._fetch<DirectorySyncJSON>({
        path: `/organizations/${this.id}/enterprise_connections/${enterpriseConnectionId}/directory`,
        method: 'POST',
        body: { name: params?.name } as any,
      })
    )?.response as unknown as DirectorySyncJSON;

    return new DirectorySync(json, this.id);
  };

  getMembershipRequests = async (
    getRequestParam?: GetMembershipRequestParams,
  ): Promise<ClerkPaginatedResponse<OrganizationMembershipRequestResource>> => {
    return await BaseResource._fetch({
      path: `/organizations/${this.id}/membership_requests`,
      method: 'GET',
      search: convertPageToOffsetSearchParams(getRequestParam),
    }).then(res => {
      const { data: requests, total_count } =
        res?.response as unknown as ClerkPaginatedResponse<OrganizationMembershipRequestJSON>;

      return {
        total_count,
        data: requests.map(request => new OrganizationMembershipRequest(request)),
      };
    });
  };

  createDomain = async (
    name: string,
    params?: Pick<CreateOrganizationDomainParams, 'enrollmentMode'>,
  ): Promise<OrganizationDomainResource> => {
    return OrganizationDomain.create(this.id, { name, enrollmentMode: params?.enrollmentMode });
  };

  prepareOwnershipVerification = async (
    domainIds: string[],
  ): Promise<OrganizationDomainsBulkOwnershipVerificationResource> => {
    return this.bulkOwnershipVerification('prepare_ownership_verification', domainIds);
  };

  attemptOwnershipVerification = async (
    domainIds: string[],
  ): Promise<OrganizationDomainsBulkOwnershipVerificationResource> => {
    return this.bulkOwnershipVerification('attempt_ownership_verification', domainIds);
  };

  private bulkOwnershipVerification = async (
    action: 'prepare_ownership_verification' | 'attempt_ownership_verification',
    domainIds: string[],
  ): Promise<OrganizationDomainsBulkOwnershipVerificationResource> => {
    const { data, errors } = (
      await BaseResource._fetch({
        path: `/organizations/${this.id}/domains/${action}/bulk`,
        method: 'POST',
        body: { organization_domain_ids: domainIds } as any,
      })
    )?.response as unknown as OrganizationDomainsBulkOwnershipVerificationJSON;

    return {
      data: (data ?? []).map(domain => new OrganizationDomain(domain)),
      errors: errors ?? [],
    };
  };

  getMemberships: GetMemberships = async getMembershipsParams => {
    return await BaseResource._fetch({
      path: `/organizations/${this.id}/memberships`,
      method: 'GET',
      // `paginated` is used in some legacy endpoints to support clerk paginated responses
      // The parameter will be dropped in FAPI v2
      search: convertPageToOffsetSearchParams({ ...getMembershipsParams, paginated: true }),
    }).then(res => {
      const { data: suggestions, total_count } =
        res?.response as unknown as ClerkPaginatedResponse<OrganizationMembershipJSON>;

      return {
        total_count,
        data: suggestions.map(suggestion => new OrganizationMembership(suggestion)),
      };
    });
  };

  getInvitations = async (
    getInvitationsParams?: GetInvitationsParams,
  ): Promise<ClerkPaginatedResponse<OrganizationInvitationResource>> => {
    return await BaseResource._fetch({
      path: `/organizations/${this.id}/invitations`,
      method: 'GET',
      search: convertPageToOffsetSearchParams(getInvitationsParams),
    }).then(res => {
      const { data: requests, total_count } =
        res?.response as unknown as ClerkPaginatedResponse<OrganizationInvitationJSON>;

      return {
        total_count,
        data: requests.map(request => new OrganizationInvitation(request)),
      };
    });
  };

  addMember = async ({ userId, role }: AddMemberParams) => {
    return await BaseResource._fetch({
      method: 'POST',
      path: `/organizations/${this.id}/memberships`,
      body: { userId, role } as any,
    }).then(res => new OrganizationMembership(res?.response as OrganizationMembershipJSON));
  };

  inviteMember = async (params: InviteMemberParams) => {
    return OrganizationInvitation.create(this.id, params);
  };

  inviteMembers = async (params: InviteMembersParams) => {
    return OrganizationInvitation.createBulk(this.id, params);
  };

  updateMember = async ({ userId, role }: UpdateMembershipParams): Promise<OrganizationMembership> => {
    return await BaseResource._fetch({
      method: 'PATCH',
      path: `/organizations/${this.id}/memberships/${userId}`,
      body: { role } as any,
    }).then(res => new OrganizationMembership(res?.response as OrganizationMembershipJSON));
  };

  removeMember = async (userId: string): Promise<OrganizationMembership> => {
    return await BaseResource._fetch({
      method: 'DELETE',
      path: `/organizations/${this.id}/memberships/${userId}`,
    }).then(res => new OrganizationMembership(res?.response as OrganizationMembershipJSON));
  };

  destroy = async (): Promise<void> => {
    return this._baseDelete();
  };

  setLogo = async ({ file }: SetOrganizationLogoParams): Promise<OrganizationResource> => {
    if (file === null) {
      return await BaseResource._fetch({
        path: `/organizations/${this.id}/logo`,
        method: 'DELETE',
      }).then(res => new Organization(res?.response as OrganizationJSON));
    }

    let body;
    let headers;
    if (typeof file === 'string') {
      body = file;
      headers = new Headers({
        'Content-Type': 'application/octet-stream',
      });
    } else {
      body = new FormData();
      body.append('file', file);
    }

    return await BaseResource._fetch({
      path: `/organizations/${this.id}/logo`,
      method: 'PUT',
      body,
      headers,
    }).then(res => new Organization(res?.response as OrganizationJSON));
  };

  initializePaymentMethod: typeof initializePaymentMethod = params => {
    return initializePaymentMethod({
      ...params,
      orgId: this.id,
    });
  };

  addPaymentMethod: typeof addPaymentMethod = params => {
    return addPaymentMethod({
      ...params,
      orgId: this.id,
    });
  };

  getPaymentMethods: typeof getPaymentMethods = params => {
    return getPaymentMethods({
      ...params,
      orgId: this.id,
    });
  };

  protected fromJSON(data: OrganizationJSON | OrganizationJSONSnapshot | null): this {
    if (!data) {
      return this;
    }

    this.id = data.id;
    this.name = data.name;
    this.slug = data.slug;
    this.imageUrl = data.image_url || '';
    this.hasImage = data.has_image || false;
    this.publicMetadata = data.public_metadata || {};
    this.membersCount = data.members_count || 0;
    this.pendingInvitationsCount = data.pending_invitations_count || 0;
    this.maxAllowedMemberships = data.max_allowed_memberships || 0;
    this.adminDeleteEnabled = data.admin_delete_enabled || false;
    this.selfServeSSOEnabled = data.self_serve_sso_enabled || false;
    this.selfServeDirectorySyncEnabled = data.self_serve_directory_sync_enabled || false;
    this.exclusiveMembership = data.exclusive_membership || false;
    this.createdAt = unixEpochToDate(data.created_at);
    this.updatedAt = unixEpochToDate(data.updated_at);
    return this;
  }

  public __internal_toSnapshot(): OrganizationJSONSnapshot {
    return {
      object: 'organization',
      id: this.id,
      name: this.name,
      slug: this.slug,
      image_url: this.imageUrl,
      has_image: this.hasImage,
      public_metadata: this.publicMetadata,
      members_count: this.membersCount,
      pending_invitations_count: this.pendingInvitationsCount,
      max_allowed_memberships: this.maxAllowedMemberships,
      admin_delete_enabled: this.adminDeleteEnabled,
      self_serve_sso_enabled: this.selfServeSSOEnabled,
      self_serve_directory_sync_enabled: this.selfServeDirectorySyncEnabled,
      exclusive_membership: this.exclusiveMembership,
      created_at: this.createdAt.getTime(),
      updated_at: this.updatedAt.getTime(),
    };
  }

  public async reload(params?: ClerkResourceReloadParams): Promise<this> {
    const { rotatingTokenNonce } = params || {};

    const json = (
      await BaseResource._fetch<OrganizationJSON>(
        {
          path: `/organizations/${this.id}`,
          method: 'GET',
          rotatingTokenNonce,
        },
        { forceUpdateClient: true },
      )
    )?.response as unknown as OrganizationJSON;

    return this.fromJSON(json);
  }
}
