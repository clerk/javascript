import type {
  EnterpriseConnectionAttributeStatement,
  EnterpriseConnectionKind,
  EnterpriseConnectionProtocol,
  OrganizationAccessDomain,
  OrganizationAccessPolicy,
  OrganizationAccessPolicyInput,
} from './organization-profile-access-panel.types';

export const DEFAULT_REVERIFICATION_HOURS = 24;

export const REVERIFICATION_HOURS: readonly number[] = [1, 12, DEFAULT_REVERIFICATION_HOURS, 7 * 24];

export type ConnectionSetupStep = 'provider' | 'createApp' | 'attributes' | 'assign' | 'configure' | 'test';

export function connectionSetupSteps(protocol: EnterpriseConnectionProtocol | null): ConnectionSetupStep[] {
  if (protocol === 'oidc') {
    return ['provider', 'createApp', 'configure', 'test'];
  }
  if (protocol === 'scim') {
    return ['provider', 'createApp', 'attributes', 'assign', 'test'];
  }
  return ['provider', 'createApp', 'attributes', 'assign', 'configure', 'test'];
}

export type SamlProviderCopy = 'saml_okta' | 'saml_microsoft' | 'saml_google' | 'saml_custom';

const SAML_PROVIDER_COPY: readonly SamlProviderCopy[] = ['saml_okta', 'saml_microsoft', 'saml_google'];

export function samlProviderCopy(provider: string): SamlProviderCopy {
  return SAML_PROVIDER_COPY.find(copy => copy === provider) ?? 'saml_custom';
}

const SAML_ATTRIBUTE_VALUES: Record<SamlProviderCopy, readonly [string, string, string]> = {
  saml_okta: ['user.profile.email', 'user.profile.firstName', 'user.profile.lastName'],
  saml_microsoft: ['user.mail', 'user.givenname', 'user.surname'],
  saml_google: ['Primary email', 'First name', 'Last name'],
  saml_custom: ['email', 'firstName', 'lastName'],
};

export function attributeStatements(
  kind: EnterpriseConnectionKind,
  provider: string,
): EnterpriseConnectionAttributeStatement[] {
  if (kind === 'directory') {
    return [
      { name: 'userName', value: 'email', required: true },
      { name: 'name.givenName', value: 'firstName', required: false },
      { name: 'name.familyName', value: 'lastName', required: false },
    ];
  }
  const [mail, firstName, lastName] = SAML_ATTRIBUTE_VALUES[samlProviderCopy(provider)];
  return [
    { name: 'mail', value: mail, required: true },
    { name: 'firstName', value: firstName, required: false },
    { name: 'lastName', value: lastName, required: false },
  ];
}

const DOMAIN_NAME = /^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/;

export function normalizeDomainName(value: string): string {
  return value.trim().toLowerCase().replace(/^@/, '');
}

export function isDomainName(value: string): boolean {
  return DOMAIN_NAME.test(normalizeDomainName(value));
}

const HTTPS_URL = /^https:\/\/[^\s/$.?#].[^\s]*$/i;

export function isHttpsUrl(value: string): boolean {
  return HTTPS_URL.test(value.trim());
}

export interface PolicyRequirements {
  hasDomains: boolean;
  ownershipVerified: boolean;
  hasConnection: boolean;
  hasDirectory: boolean;
}

export function policyRequirements(
  values: Pick<
    OrganizationAccessPolicyInput,
    'domainIds' | 'authentication' | 'ssoConnectionIds' | 'enrollmentMode' | 'directoryConnectionId'
  >,
  domains: readonly OrganizationAccessDomain[],
  isDefault: boolean,
): PolicyRequirements {
  const policyDomains = domains.filter(domain => values.domainIds.includes(domain.id));
  return {
    hasDomains: isDefault || policyDomains.length > 0,
    ownershipVerified:
      values.authentication !== 'sso' || policyDomains.every(domain => domain.ownership.status === 'verified'),
    hasConnection: values.authentication !== 'sso' || values.ssoConnectionIds.length > 0,
    hasDirectory: values.enrollmentMode !== 'directory_sync' || values.directoryConnectionId !== null,
  };
}

export function meetsPolicyRequirements(requirements: PolicyRequirements): boolean {
  return (
    requirements.hasDomains && requirements.ownershipVerified && requirements.hasConnection && requirements.hasDirectory
  );
}

export function policyDomainNames(
  policy: Pick<OrganizationAccessPolicy, 'domainIds'>,
  domains: readonly OrganizationAccessDomain[],
): string[] {
  return policy.domainIds.flatMap(id => domains.find(domain => domain.id === id)?.name ?? []);
}

export function splitPolicies(policies: readonly OrganizationAccessPolicy[]): {
  active: OrganizationAccessPolicy[];
  inactive: OrganizationAccessPolicy[];
} {
  const targeted = policies.filter(policy => !policy.isDefault);
  const fallback = policies.filter(policy => policy.isDefault);
  return {
    active: [...targeted.filter(policy => policy.status === 'active'), ...fallback],
    inactive: targeted.filter(policy => policy.status !== 'active'),
  };
}

export const POLICY_SUB_PAGE = 'policy';
