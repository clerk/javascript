import type { DeletedObjectResource } from './deletedObject';
import type { ClerkPaginatedResponse } from './pagination';

export type OAuthTrustedIssuerState = 'never_used' | 'working' | 'failing';

export interface OAuthTrustedIssuerStatusJSON {
  state: OAuthTrustedIssuerState;
  last_used_at: number | null;
  last_failed_at: number | null;
  last_failure_reason: string | null;
  last_failure_detail: string | null;
}

export interface OAuthTrustedIssuerJSON {
  object: 'oauth_trusted_issuer';
  id: string;
  issuer: string;
  tenant: string | null;
  jwks_uri: string;
  enterprise_connection_id: string | null;
  allowed_client_ids: string[];
  access_token_ttl: number | null;
  status: OAuthTrustedIssuerStatusJSON;
  created_at: number;
  updated_at: number;
}

export type OAuthTrustedIssuerJSONSnapshot = OAuthTrustedIssuerJSON;

export interface OAuthTrustedIssuerStatus {
  state: OAuthTrustedIssuerState;
  lastUsedAt: Date | null;
  lastFailedAt: Date | null;
  lastFailureReason: string | null;
  lastFailureDetail: string | null;
}

export interface OAuthTrustedIssuerResource {
  id: string;
  issuer: string;
  tenant: string | null;
  jwksUri: string;
  enterpriseConnectionId: string | null;
  allowedClientIds: string[];
  accessTokenTtl: number | null;
  status: OAuthTrustedIssuerStatus;
  createdAt: Date;
  updatedAt: Date;
  __internal_toSnapshot: () => OAuthTrustedIssuerJSONSnapshot;
}

export type CreateOAuthTrustedIssuerParams = {
  issuer?: string;
  tenant?: string;
  jwksUri?: string;
  enterpriseConnectionId?: string;
  allowedClientIds?: string[];
  accessTokenTtl?: number;
};

export type UpdateOAuthTrustedIssuerParams = {
  jwksUri?: string;
  enterpriseConnectionId?: string | null;
  allowedClientIds?: string[];
  accessTokenTtl?: number | null;
};

export interface OAuthTrustedIssuersResource {
  /**
   * Lists the identity providers whose ID-JAGs the instance accepts for the organization's members.
   * Requires the `org:sys_trusted_issuers:manage` permission.
   */
  getIssuers: () => Promise<ClerkPaginatedResponse<OAuthTrustedIssuerResource>>;
  /**
   * Gets a trusted identity provider by its ID.
   */
  getIssuer: (issuerId: string) => Promise<OAuthTrustedIssuerResource>;
  /**
   * Trusts an identity provider. Its `issuer` and `tenant` cannot be changed afterwards. The `issuer` may be omitted
   * when `enterpriseConnectionId` names an OIDC connection with a discovery URL, in which case Clerk reads it from
   * that connection. `accessTokenTtl` caps, in seconds, how long access tokens from this provider live.
   */
  createIssuer: (params: CreateOAuthTrustedIssuerParams) => Promise<OAuthTrustedIssuerResource>;
  /**
   * Updates a trusted identity provider. A `null` `enterpriseConnectionId` unlinks the connection, an empty
   * `allowedClientIds` admits every client, and a `null` or `0` `accessTokenTtl` removes the lifetime cap.
   */
  updateIssuer: (issuerId: string, params: UpdateOAuthTrustedIssuerParams) => Promise<OAuthTrustedIssuerResource>;
  /**
   * Stops trusting an identity provider.
   */
  deleteIssuer: (issuerId: string) => Promise<DeletedObjectResource>;
}
