import type {
  EmailAddressResource,
  EnterpriseConnectionResource,
  EnterpriseOAuthConfigResource,
  OrganizationDomainResource,
  SamlAccountConnectionResource,
  UserResource,
} from '@clerk/shared/types';
import { describe, expect, it } from 'vitest';

import {
  areConnectionDomainsReady,
  connectionBackingEmail,
  defaultConnectionDomains,
  domainsClaimedByOtherConnections,
  isEnterpriseConnectionConfigured,
  organizationEnterpriseConnection,
  sortEnterpriseConnections,
} from '../organizationEnterpriseConnection';

const makeSamlConnection = (overrides: Partial<SamlAccountConnectionResource> = {}): SamlAccountConnectionResource =>
  ({
    id: 'saml_1',
    idpEntityId: '',
    idpSsoUrl: '',
    idpCertificate: '',
    idpMetadataUrl: '',
    ...overrides,
  }) as SamlAccountConnectionResource;

const makeOauthConfig = (overrides: Partial<EnterpriseOAuthConfigResource> = {}): EnterpriseOAuthConfigResource =>
  ({
    id: 'oauth_1',
    name: 'oidc',
    clientId: '',
    ...overrides,
  }) as EnterpriseOAuthConfigResource;

const makeConnection = (overrides: Partial<EnterpriseConnectionResource> = {}): EnterpriseConnectionResource =>
  ({
    id: 'enc_1',
    name: 'acme.com',
    active: false,
    provider: 'saml_okta',
    organizationId: 'org_1',
    samlConnection: null,
    ...overrides,
  }) as EnterpriseConnectionResource;

const makeEmail = (status: 'verified' | 'unverified' | null): EmailAddressResource =>
  ({
    id: 'idn_1',
    emailAddress: 'admin@acme.com',
    verification: { status },
  }) as EmailAddressResource;

const fullyConfiguredSaml = makeSamlConnection({
  idpEntityId: 'https://idp.example.com/entity',
  idpSsoUrl: 'https://idp.example.com/sso',
  idpCertificate: 'CERT',
  idpMetadataUrl: 'https://idp.example.com/metadata',
});

const configuredOidc = makeOauthConfig({
  clientId: 'client_abc',
  discoveryUrl: 'https://idp.example.com/.well-known/openid-configuration',
});

const makeOidcConnection = (overrides: Partial<EnterpriseConnectionResource> = {}): EnterpriseConnectionResource =>
  makeConnection({ provider: 'oauth_custom_acme', samlConnection: null, oauthConfig: configuredOidc, ...overrides });

// Builds the entity with sensible defaults; each test overrides what it cares
// about.
const derive = (overrides: Partial<Parameters<typeof organizationEnterpriseConnection>[0]> = {}) =>
  organizationEnterpriseConnection({
    connection: undefined,
    primaryEmail: makeEmail('verified'),
    hasSuccessfulTestRun: false,
    ...overrides,
  });

describe('organizationEnterpriseConnection', () => {
  describe('hasConnection', () => {
    it('undefined connection → false', () => {
      expect(derive({ connection: undefined }).hasConnection).toBe(false);
    });
    it('null connection → false', () => {
      expect(derive({ connection: null }).hasConnection).toBe(false);
    });
    it('connection present → true', () => {
      expect(derive({ connection: makeConnection() }).hasConnection).toBe(true);
    });
  });

  describe('provider', () => {
    it('undefined connection → undefined', () => {
      expect(derive({ connection: undefined }).provider).toBeUndefined();
    });
    it('connection → its provider', () => {
      expect(derive({ connection: makeConnection({ provider: 'saml_custom' }) }).provider).toBe('saml_custom');
    });
    it('carries a custom OIDC key verbatim', () => {
      expect(derive({ connection: makeConnection({ provider: 'oauth_custom_clerk_dev' }) }).provider).toBe(
        'oauth_custom_clerk_dev',
      );
    });
  });

  describe('isActive', () => {
    it('undefined connection → false', () => {
      expect(derive({ connection: undefined }).isActive).toBe(false);
    });
    it('null connection → false', () => {
      expect(derive({ connection: null }).isActive).toBe(false);
    });
    it('inactive connection → false', () => {
      expect(derive({ connection: makeConnection({ active: false }) }).isActive).toBe(false);
    });
    it('active connection → true', () => {
      expect(derive({ connection: makeConnection({ active: true }) }).isActive).toBe(true);
    });
  });

  describe('hasMinimumConfiguration', () => {
    it('undefined connection → false', () => {
      expect(derive({ connection: undefined }).hasMinimumConfiguration).toBe(false);
    });
    it('no saml config → false', () => {
      expect(derive({ connection: makeConnection({ samlConnection: null }) }).hasMinimumConfiguration).toBe(false);
    });
    it('empty saml config → false', () => {
      expect(
        derive({ connection: makeConnection({ samlConnection: makeSamlConnection() }) }).hasMinimumConfiguration,
      ).toBe(false);
    });
    it('saml idpSsoUrl + idpEntityId present → true', () => {
      expect(
        derive({ connection: makeConnection({ samlConnection: fullyConfiguredSaml }) }).hasMinimumConfiguration,
      ).toBe(true);
    });
    it('saml idpSsoUrl only → false', () => {
      expect(
        derive({
          connection: makeConnection({
            samlConnection: makeSamlConnection({ idpSsoUrl: 'https://idp.example.com/sso' }),
          }),
        }).hasMinimumConfiguration,
      ).toBe(false);
    });
    it('oidc client id and discovery URL present → true', () => {
      expect(derive({ connection: makeOidcConnection() }).hasMinimumConfiguration).toBe(true);
    });
    it('oidc client id without endpoints → false', () => {
      expect(
        derive({ connection: makeOidcConnection({ oauthConfig: makeOauthConfig({ clientId: 'client_abc' }) }) })
          .hasMinimumConfiguration,
      ).toBe(false);
    });
    it('oidc client id with manual authorization and token URLs → true', () => {
      expect(
        derive({
          connection: makeOidcConnection({
            oauthConfig: makeOauthConfig({
              clientId: 'client_abc',
              authUrl: 'https://idp.example.com/authorize',
              tokenUrl: 'https://idp.example.com/token',
            }),
          }),
        }).hasMinimumConfiguration,
      ).toBe(true);
    });
    it('oidc without oauth config → false', () => {
      expect(derive({ connection: makeOidcConnection({ oauthConfig: null }) }).hasMinimumConfiguration).toBe(false);
    });
    it('oidc with empty client id → false', () => {
      expect(
        derive({ connection: makeOidcConnection({ oauthConfig: makeOauthConfig() }) }).hasMinimumConfiguration,
      ).toBe(false);
    });
  });

  describe('hasSuccessfulTestRun', () => {
    it('false input → false', () => {
      expect(derive({ hasSuccessfulTestRun: false }).hasSuccessfulTestRun).toBe(false);
    });
    it('true input → true', () => {
      expect(derive({ hasSuccessfulTestRun: true }).hasSuccessfulTestRun).toBe(true);
    });
  });

  describe('status', () => {
    it('undefined connection → unconfigured', () => {
      expect(derive({ connection: undefined }).status).toBe('unconfigured');
    });
    it('null connection → unconfigured', () => {
      expect(derive({ connection: null }).status).toBe('unconfigured');
    });
    it('created but unconfigured connection → in_progress', () => {
      expect(derive({ connection: makeConnection({ samlConnection: null }) }).status).toBe('in_progress');
    });
    it('partially configured connection → in_progress', () => {
      expect(
        derive({
          connection: makeConnection({
            samlConnection: makeSamlConnection({ idpSsoUrl: 'https://idp.example.com/sso' }),
          }),
        }).status,
      ).toBe('in_progress');
    });
    it('configured but not yet successfully tested → in_progress', () => {
      expect(
        derive({
          connection: makeConnection({ samlConnection: fullyConfiguredSaml, active: false }),
          hasSuccessfulTestRun: false,
        }).status,
      ).toBe('in_progress');
    });
    it('successfully tested but not minimally configured → in_progress', () => {
      expect(
        derive({
          connection: makeConnection({ samlConnection: null, active: false }),
          hasSuccessfulTestRun: true,
        }).status,
      ).toBe('in_progress');
    });
    it('configured + successfully tested + not active → inactive', () => {
      expect(
        derive({
          connection: makeConnection({ samlConnection: fullyConfiguredSaml, active: false }),
          hasSuccessfulTestRun: true,
        }).status,
      ).toBe('inactive');
    });
    it('active connection → active', () => {
      expect(derive({ connection: makeConnection({ samlConnection: fullyConfiguredSaml, active: true }) }).status).toBe(
        'active',
      );
    });
    it('active wins over configured + successfully tested', () => {
      expect(
        derive({
          connection: makeConnection({ samlConnection: fullyConfiguredSaml, active: true }),
          hasSuccessfulTestRun: true,
        }).status,
      ).toBe('active');
    });
    it('active wins even for an unconfigured, untested connection', () => {
      expect(
        derive({
          connection: makeConnection({ samlConnection: null, active: true }),
          hasSuccessfulTestRun: false,
        }).status,
      ).toBe('active');
    });
    it('oidc configured + successfully tested + not active → inactive', () => {
      expect(
        derive({
          connection: makeOidcConnection({ active: false }),
          hasSuccessfulTestRun: true,
        }).status,
      ).toBe('inactive');
    });
    it('active oidc connection → active', () => {
      expect(derive({ connection: makeOidcConnection({ active: true }) }).status).toBe('active');
    });
  });

  it('leaves inputs unchanged and produces a deep-equal entity for identical inputs', () => {
    const connection = makeConnection({ samlConnection: fullyConfiguredSaml, active: true });
    const inputs = { connection, hasSuccessfulTestRun: true } as const;

    const original = structuredClone(inputs);
    const entity = organizationEnterpriseConnection(inputs);
    expect(inputs).toEqual(original);
    expect(entity).toEqual(organizationEnterpriseConnection(original));
  });

  it('carries the expected field values for a fully configured connection', () => {
    const entity = derive({
      connection: makeConnection({ provider: 'saml_custom', samlConnection: fullyConfiguredSaml, active: true }),
      primaryEmail: makeEmail('verified'),
      hasSuccessfulTestRun: true,
    });

    expect(entity).toEqual({
      provider: 'saml_custom',
      hasConnection: true,
      isActive: true,
      hasMinimumConfiguration: true,
      hasSuccessfulTestRun: true,
      status: 'active',
    });
  });
});

describe('isEnterpriseConnectionConfigured', () => {
  it('undefined connection → false', () => {
    expect(isEnterpriseConnectionConfigured(undefined)).toBe(false);
  });
  it('null connection → false', () => {
    expect(isEnterpriseConnectionConfigured(null)).toBe(false);
  });
  it('no saml config → false', () => {
    expect(isEnterpriseConnectionConfigured(makeConnection({ samlConnection: null }))).toBe(false);
  });
  it('empty saml config → false', () => {
    expect(isEnterpriseConnectionConfigured(makeConnection({ samlConnection: makeSamlConnection() }))).toBe(false);
  });
  it('idpSsoUrl only → false', () => {
    expect(
      isEnterpriseConnectionConfigured(
        makeConnection({ samlConnection: makeSamlConnection({ idpSsoUrl: 'https://idp.example.com/sso' }) }),
      ),
    ).toBe(false);
  });
  it('idpSsoUrl + idpEntityId present → true', () => {
    expect(isEnterpriseConnectionConfigured(makeConnection({ samlConnection: fullyConfiguredSaml }))).toBe(true);
  });
  it('oidc with no oauth config → false', () => {
    expect(isEnterpriseConnectionConfigured(makeOidcConnection({ oauthConfig: null }))).toBe(false);
  });
  it('oidc with empty client id → false', () => {
    expect(isEnterpriseConnectionConfigured(makeOidcConnection({ oauthConfig: makeOauthConfig() }))).toBe(false);
  });
  it('oidc with client id and discovery URL present → true', () => {
    expect(isEnterpriseConnectionConfigured(makeOidcConnection())).toBe(true);
  });
  it('oidc with client id but no endpoints → false', () => {
    expect(
      isEnterpriseConnectionConfigured(
        makeOidcConnection({ oauthConfig: makeOauthConfig({ clientId: 'client_abc' }) }),
      ),
    ).toBe(false);
  });
  it('oidc with client id and manual authorization and token URLs → true', () => {
    expect(
      isEnterpriseConnectionConfigured(
        makeOidcConnection({
          oauthConfig: makeOauthConfig({
            clientId: 'client_abc',
            authUrl: 'https://idp.example.com/authorize',
            tokenUrl: 'https://idp.example.com/token',
          }),
        }),
      ),
    ).toBe(true);
  });
  it('branches on provider: an oidc connection is not satisfied by saml fields', () => {
    expect(
      isEnterpriseConnectionConfigured(
        makeOidcConnection({ oauthConfig: makeOauthConfig(), samlConnection: fullyConfiguredSaml }),
      ),
    ).toBe(false);
  });
  it('branches on provider: a saml connection is not satisfied by oauth fields', () => {
    expect(
      isEnterpriseConnectionConfigured(
        makeConnection({ provider: 'saml_okta', samlConnection: null, oauthConfig: configuredOidc }),
      ),
    ).toBe(false);
  });
  it('matches the derived `hasMinimumConfiguration` field', () => {
    const connection = makeConnection({ samlConnection: fullyConfiguredSaml });
    expect(isEnterpriseConnectionConfigured(connection)).toBe(derive({ connection }).hasMinimumConfiguration);
  });
  it('matches the derived `hasMinimumConfiguration` field for oidc', () => {
    const connection = makeOidcConnection();
    expect(isEnterpriseConnectionConfigured(connection)).toBe(derive({ connection }).hasMinimumConfiguration);
  });
});

const makeDomain = (name: string, status: 'verified' | 'unverified' | null): OrganizationDomainResource =>
  ({
    id: `dmn_${name}`,
    name,
    ownershipVerification: status ? { status } : null,
  }) as OrganizationDomainResource;

describe('domainsClaimedByOtherConnections', () => {
  const connection = (id: string, name: string, domains: string[]) =>
    ({ id, name, domains }) as unknown as EnterpriseConnectionResource;

  it('maps each domain of every other connection to that connection name', () => {
    const claimed = domainsClaimedByOtherConnections(
      [connection('ent_1', 'Okta', ['acme.com']), connection('ent_2', 'Google', ['example.com', 'other.com'])],
      'ent_1',
    );

    expect(claimed.get('acme.com')).toBeUndefined();
    expect(claimed.get('example.com')).toBe('Google');
    expect(claimed.get('other.com')).toBe('Google');
  });

  it('treats every connection as another one while the scope is new', () => {
    const claimed = domainsClaimedByOtherConnections([connection('ent_1', 'Okta', ['acme.com'])], undefined);

    expect(claimed.get('acme.com')).toBe('Okta');
  });
});

describe('defaultConnectionDomains', () => {
  it('keeps verified domains no other connection claims', () => {
    const domains = [
      makeDomain('acme.com', 'verified'),
      makeDomain('pending.com', 'unverified'),
      makeDomain('taken.com', 'verified'),
    ];

    expect(defaultConnectionDomains(domains, new Map([['taken.com', 'Okta']]))).toEqual(['acme.com']);
  });

  it('undefined domains → empty', () => {
    expect(defaultConnectionDomains(undefined, new Map())).toEqual([]);
  });
});

describe('areConnectionDomainsReady', () => {
  it('no connection domains → false', () => {
    expect(areConnectionDomainsReady([], [makeDomain('acme.com', 'verified')])).toBe(false);
  });
  it('every connection domain verified → true', () => {
    expect(areConnectionDomainsReady(['acme.com'], [makeDomain('acme.com', 'verified')])).toBe(true);
  });
  it('a connection domain another connection claims → false', () => {
    expect(
      areConnectionDomainsReady(['acme.com'], [makeDomain('acme.com', 'verified')], new Map([['acme.com', 'Other']])),
    ).toBe(false);
  });
  it('a connection domain still unverified → false', () => {
    expect(
      areConnectionDomainsReady(
        ['acme.com', 'pending.com'],
        [makeDomain('acme.com', 'verified'), makeDomain('pending.com', 'unverified')],
      ),
    ).toBe(false);
  });
  it('an unverified organization domain outside the connection does not block', () => {
    expect(
      areConnectionDomainsReady(['acme.com'], [makeDomain('acme.com', 'verified'), makeDomain('pending.com', null)]),
    ).toBe(true);
  });
  it('a connection domain missing from the organization list counts as ready', () => {
    expect(areConnectionDomainsReady(['legacy.com'], [])).toBe(true);
  });
});

describe('connectionBackingEmail', () => {
  const email = (id: string, status: 'verified' | 'unverified'): EmailAddressResource =>
    ({ id, emailAddress: `${id}@acme.com`, verification: { status } }) as EmailAddressResource;

  const makeUser = (overrides: Partial<UserResource>): UserResource => overrides;

  it('returns the primary email when one is present', () => {
    const primary = email('primary', 'verified');
    const unverified = email('other', 'unverified');
    const user = makeUser({ primaryEmailAddress: primary, emailAddresses: [primary, unverified] });
    expect(connectionBackingEmail(user)).toBe(primary);
  });

  it('falls back to the first unverified address when there is no primary', () => {
    const unverified = email('pending', 'unverified');
    const verified = email('done', 'verified');
    const user = makeUser({ primaryEmailAddress: null, emailAddresses: [verified, unverified] });
    expect(connectionBackingEmail(user)).toBe(unverified);
  });

  it('returns undefined when there is no primary and every address is verified', () => {
    const verified = email('done', 'verified');
    const user = makeUser({ primaryEmailAddress: null, emailAddresses: [verified] });
    expect(connectionBackingEmail(user)).toBeUndefined();
  });

  it('returns undefined for a null or undefined user', () => {
    expect(connectionBackingEmail(null)).toBeUndefined();
    expect(connectionBackingEmail(undefined)).toBeUndefined();
  });
});

describe('sortEnterpriseConnections', () => {
  const at = (id: string, createdAt: Date | null) => makeConnection({ id, createdAt });

  it('orders by createdAt ascending regardless of the input order', () => {
    const older = at('enc_b', new Date('2024-01-01T00:00:00Z'));
    const newer = at('enc_a', new Date('2024-06-01T00:00:00Z'));

    expect(sortEnterpriseConnections([newer, older]).map(c => c.id)).toEqual(['enc_b', 'enc_a']);
  });

  it('puts connections without a createdAt last', () => {
    const dated = at('enc_b', new Date('2024-01-01T00:00:00Z'));
    const undated = at('enc_a', null);

    expect(sortEnterpriseConnections([undated, dated]).map(c => c.id)).toEqual(['enc_b', 'enc_a']);
  });

  it('breaks createdAt ties by id', () => {
    const sameInstant = new Date('2024-01-01T00:00:00Z');
    const connections = [at('enc_c', sameInstant), at('enc_a', sameInstant), at('enc_b', sameInstant)];

    expect(sortEnterpriseConnections(connections).map(c => c.id)).toEqual(['enc_a', 'enc_b', 'enc_c']);
  });

  it('breaks ties by id among connections without a createdAt', () => {
    expect(sortEnterpriseConnections([at('enc_z', null), at('enc_a', null)]).map(c => c.id)).toEqual([
      'enc_a',
      'enc_z',
    ]);
  });

  it('does not mutate the input array', () => {
    const connections = [at('enc_b', new Date('2024-06-01T00:00:00Z')), at('enc_a', new Date('2024-01-01T00:00:00Z'))];

    sortEnterpriseConnections(connections);

    expect(connections.map(c => c.id)).toEqual(['enc_b', 'enc_a']);
  });
});
