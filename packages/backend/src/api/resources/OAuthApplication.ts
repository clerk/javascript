import type { OAuthApplicationClientIdMetadataDocumentDetailsJSON, OAuthApplicationJSON } from './JSON';

/**
 * The admission and metadata state of a client identified by a Client ID Metadata Document (CIMD).
 */
export type OAuthApplicationClientIdMetadataDocumentDetails = {
  /** Whether the client was pre-registered through the Dashboard or the Backend API. `false` when Clerk provisioned it on the client's first OAuth flow. */
  preRegistered: boolean;
  /** Whether the instance currently admits the client. Pre-registered clients are `'explicitly_allowed'`. Other clients are `'blocked'` when the instance blocks implicitly allowed clients, and `'implicitly_allowed'` otherwise. */
  status: 'explicitly_allowed' | 'implicitly_allowed' | 'blocked';
  /** The outcome of the last metadata document fetch, or `'metadata_unavailable'` when no fetched document backs the client. */
  metadataStatus: 'ok' | 'error' | 'metadata_unavailable';
  /** The Unix timestamp, in milliseconds, of the last successful metadata document fetch. */
  metadataFetchedAt: number | null;
  /** Why the last metadata document fetch failed, when `metadataStatus` is `'error'`. */
  metadataError: string | null;
};

function clientIdMetadataDocumentDetailsFromJSON(
  data: OAuthApplicationClientIdMetadataDocumentDetailsJSON | null,
): OAuthApplicationClientIdMetadataDocumentDetails | null {
  if (!data) {
    return null;
  }
  return {
    preRegistered: data.pre_registered,
    status: data.status,
    metadataStatus: data.metadata_status,
    metadataFetchedAt: data.metadata_fetched_at,
    metadataError: data.metadata_error,
  };
}

/**
 * The Backend `OAuthApplication` object holds information about an OAuth application.
 */
export class OAuthApplication {
  constructor(
    /** The unique identifier for the OAuth application. */
    readonly id: string,
    /** The ID of the instance that this OAuth application belongs to. */
    readonly instanceId: string,
    /** The name of the new OAuth application. */
    readonly name: string,
    /** The ID of the client associated with the OAuth application. */
    readonly clientId: string,
    /** The public-facing URL of the OAuth application, often shown on consent screens. */
    readonly clientUri: string | null,
    /** The URL of the image or logo representing the OAuth application. */
    readonly clientImageUrl: string | null,
    /** Whether the OAuth application is dynamically registered. */
    readonly dynamicallyRegistered: boolean,
    /** Whether the consent screen should be displayed in the authentication flow. Cannot be disabled for dynamically registered OAuth applications. */
    readonly consentScreenEnabled: boolean,
    /** Whether the Proof Key of Code Exchange (PKCE) flow should be required in the authentication flow. */
    readonly pkceRequired: boolean,
    /** Whether the client is public. If true, the Proof Key of Code Exchange (PKCE) flow can be used. */
    readonly isPublic: boolean, // NOTE: `public` is reserved
    /** Scopes for the new OAuth application. */
    readonly scopes: string,
    /** An array of redirect URIs of the new OAuth application. */
    readonly redirectUris: Array<string>,
    /** The URL used to authorize the user and obtain an authorization code. */
    readonly authorizeUrl: string,
    /** The URL used by the client to exchange an authorization code for an access token. */
    readonly tokenFetchUrl: string,
    /** The URL where the client can retrieve user information using an access token. */
    readonly userInfoUrl: string,
    /** The OpenID Connect discovery endpoint URL for this OAuth application. */
    readonly discoveryUrl: string,
    /** The URL used to introspect and validate issued access tokens. */
    readonly tokenIntrospectionUrl: string,
    /** The Unix timestamp when the OAuth application was first created. */
    readonly createdAt: number,
    /** The Unix timestamp when the OAuth application was last updated. */
    readonly updatedAt: number,
    /** The client secret associated with the OAuth application. Empty if public client. */
    readonly clientSecret?: string,
    /** Whether the `clientId` is the HTTPS URL of the client's Client ID Metadata Document (CIMD) rather than an identifier Clerk generated. CIMD clients are always public, with PKCE and the consent screen required. */
    readonly clientIdMetadataDocument: boolean = false,
    /** The admission and metadata state of the client. `null` unless `clientIdMetadataDocument` is `true`. */
    readonly clientIdMetadataDocumentDetails: OAuthApplicationClientIdMetadataDocumentDetails | null = null,
  ) {}

  static fromJSON(data: OAuthApplicationJSON) {
    return new OAuthApplication(
      data.id,
      data.instance_id,
      data.name,
      data.client_id,
      data.client_uri,
      data.client_image_url,
      data.dynamically_registered,
      data.consent_screen_enabled,
      data.pkce_required,
      data.public,
      data.scopes,
      data.redirect_uris,
      data.authorize_url,
      data.token_fetch_url,
      data.user_info_url,
      data.discovery_url,
      data.token_introspection_url,
      data.created_at,
      data.updated_at,
      data.client_secret,
      data.client_id_metadata_document,
      clientIdMetadataDocumentDetailsFromJSON(data.client_id_metadata_document_details),
    );
  }
}
