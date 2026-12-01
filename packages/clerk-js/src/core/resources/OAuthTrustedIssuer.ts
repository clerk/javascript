import type {
  OAuthTrustedIssuerJSON,
  OAuthTrustedIssuerJSONSnapshot,
  OAuthTrustedIssuerResource,
  OAuthTrustedIssuerStatus,
} from '@clerk/shared/types';

import { unixEpochToDate } from '../../utils/date';

const toDateOrNull = (value: number | null): Date | null => (value ? unixEpochToDate(value) : null);

export class OAuthTrustedIssuer implements OAuthTrustedIssuerResource {
  id!: string;
  issuer!: string;
  tenant: string | null = null;
  jwksUri!: string;
  enterpriseConnectionId: string | null = null;
  allowedClientIds: string[] = [];
  accessTokenTtl: number | null = null;
  status!: OAuthTrustedIssuerStatus;
  createdAt!: Date;
  updatedAt!: Date;

  constructor(data: OAuthTrustedIssuerJSON | OAuthTrustedIssuerJSONSnapshot) {
    this.fromJSON(data);
  }

  private fromJSON(data: OAuthTrustedIssuerJSON | OAuthTrustedIssuerJSONSnapshot | null): this {
    if (!data) {
      return this;
    }

    this.id = data.id;
    this.issuer = data.issuer;
    this.tenant = data.tenant ?? null;
    this.jwksUri = data.jwks_uri;
    this.enterpriseConnectionId = data.enterprise_connection_id ?? null;
    this.allowedClientIds = data.allowed_client_ids ?? [];
    this.accessTokenTtl = data.access_token_ttl ?? null;
    this.status = {
      state: data.status?.state ?? 'never_used',
      lastUsedAt: toDateOrNull(data.status?.last_used_at ?? null),
      lastFailedAt: toDateOrNull(data.status?.last_failed_at ?? null),
      lastFailureReason: data.status?.last_failure_reason ?? null,
      lastFailureDetail: data.status?.last_failure_detail ?? null,
    };
    this.createdAt = unixEpochToDate(data.created_at);
    this.updatedAt = unixEpochToDate(data.updated_at);

    return this;
  }

  public __internal_toSnapshot(): OAuthTrustedIssuerJSONSnapshot {
    return {
      object: 'oauth_trusted_issuer',
      id: this.id,
      issuer: this.issuer,
      tenant: this.tenant,
      jwks_uri: this.jwksUri,
      enterprise_connection_id: this.enterpriseConnectionId,
      allowed_client_ids: this.allowedClientIds,
      access_token_ttl: this.accessTokenTtl,
      status: {
        state: this.status.state,
        last_used_at: this.status.lastUsedAt?.getTime() ?? null,
        last_failed_at: this.status.lastFailedAt?.getTime() ?? null,
        last_failure_reason: this.status.lastFailureReason,
        last_failure_detail: this.status.lastFailureDetail,
      },
      created_at: this.createdAt.getTime(),
      updated_at: this.updatedAt.getTime(),
    };
  }
}
