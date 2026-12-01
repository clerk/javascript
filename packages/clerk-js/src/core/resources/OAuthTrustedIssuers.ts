import type {
  ClerkPaginatedResponse,
  CreateOAuthTrustedIssuerParams,
  DeletedObjectJSON,
  DeletedObjectResource,
  OAuthTrustedIssuerJSON,
  OAuthTrustedIssuerResource,
  OAuthTrustedIssuersResource,
  UpdateOAuthTrustedIssuerParams,
} from '@clerk/shared/types';

import { BaseResource } from './Base';
import { DeletedObject } from './DeletedObject';
import { OAuthTrustedIssuer } from './OAuthTrustedIssuer';

const toClientIdsBody = (clientIds: string[] | undefined): string[] | undefined => {
  if (clientIds === undefined) {
    return undefined;
  }
  return clientIds.length === 0 ? [''] : clientIds;
};

export class OAuthTrustedIssuers implements OAuthTrustedIssuersResource {
  declare private readonly organization: { id: string };

  constructor(organization: { id: string }) {
    Object.defineProperty(this, 'organization', { value: organization, enumerable: false });
  }

  private get path(): string {
    return `/organizations/${this.organization.id}/oauth_trusted_issuers`;
  }

  getIssuers = async (): Promise<ClerkPaginatedResponse<OAuthTrustedIssuerResource>> => {
    const json = (
      await BaseResource._fetch({
        path: this.path,
        method: 'GET',
      })
    )?.response as unknown as ClerkPaginatedResponse<OAuthTrustedIssuerJSON> | undefined;

    return {
      data: (json?.data ?? []).map(issuer => new OAuthTrustedIssuer(issuer)),
      total_count: json?.total_count ?? 0,
    };
  };

  getIssuer = async (issuerId: string): Promise<OAuthTrustedIssuerResource> => {
    const json = (
      await BaseResource._fetch({
        path: `${this.path}/${issuerId}`,
        method: 'GET',
      })
    )?.response as unknown as OAuthTrustedIssuerJSON;

    return new OAuthTrustedIssuer(json);
  };

  createIssuer = async (params: CreateOAuthTrustedIssuerParams): Promise<OAuthTrustedIssuerResource> => {
    const json = (
      await BaseResource._fetch({
        path: this.path,
        method: 'POST',
        body: {
          issuer: params.issuer,
          tenant: params.tenant,
          jwks_uri: params.jwksUri,
          enterprise_connection_id: params.enterpriseConnectionId,
          allowed_client_ids: params.allowedClientIds?.length ? params.allowedClientIds : undefined,
          access_token_ttl: params.accessTokenTtl,
        } as any,
      })
    )?.response as unknown as OAuthTrustedIssuerJSON;

    return new OAuthTrustedIssuer(json);
  };

  updateIssuer = async (
    issuerId: string,
    params: UpdateOAuthTrustedIssuerParams,
  ): Promise<OAuthTrustedIssuerResource> => {
    const json = (
      await BaseResource._fetch({
        path: `${this.path}/${issuerId}`,
        method: 'PATCH',
        body: {
          jwks_uri: params.jwksUri,
          enterprise_connection_id: params.enterpriseConnectionId === null ? '' : params.enterpriseConnectionId,
          allowed_client_ids: toClientIdsBody(params.allowedClientIds),
          access_token_ttl: params.accessTokenTtl === null ? 0 : params.accessTokenTtl,
        } as any,
      })
    )?.response as unknown as OAuthTrustedIssuerJSON;

    return new OAuthTrustedIssuer(json);
  };

  deleteIssuer = async (issuerId: string): Promise<DeletedObjectResource> => {
    const json = (
      await BaseResource._fetch<DeletedObjectJSON>({
        path: `${this.path}/${issuerId}`,
        method: 'DELETE',
      })
    )?.response as unknown as DeletedObjectJSON;

    return new DeletedObject(json);
  };
}
