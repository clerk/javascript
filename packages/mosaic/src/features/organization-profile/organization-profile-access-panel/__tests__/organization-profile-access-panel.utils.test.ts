import { describe, expect, it } from 'vitest';

import type { OrganizationAccessDomain } from '../organization-profile-access-panel.types';
import { isDomainName, meetsPolicyRequirements, policyRequirements } from '../organization-profile-access-panel.utils';

const domain = (id: string, ownership: 'verified' | 'unverified'): OrganizationAccessDomain => ({
  id,
  name: `${id}.com`,
  associationVerified: true,
  ownership: { status: ownership, recordType: 'TXT', recordHost: '', recordValue: '' },
});

const domains = [domain('verified', 'verified'), domain('unverified', 'unverified')];

const base = {
  domainIds: ['verified'],
  authentication: 'default' as const,
  ssoConnectionIds: [],
  enrollmentMode: 'manual_invitation' as const,
  directoryConnectionId: null,
};

describe('policyRequirements', () => {
  it.each([
    ['a domain with default sign-in', base, false, true],
    ['no domain', { ...base, domainIds: [] }, false, false],
    ['no domain on the default policy', { ...base, domainIds: [] }, true, true],
    ['SSO without a connection', { ...base, authentication: 'sso' as const }, false, false],
    ['SSO with a connection', { ...base, authentication: 'sso' as const, ssoConnectionIds: ['conn'] }, false, true],
    [
      'SSO on a domain whose ownership is unverified',
      { ...base, domainIds: ['verified', 'unverified'], authentication: 'sso' as const, ssoConnectionIds: ['conn'] },
      false,
      false,
    ],
    ['directory sync without a directory', { ...base, enrollmentMode: 'directory_sync' as const }, false, false],
    [
      'directory sync with a directory',
      { ...base, enrollmentMode: 'directory_sync' as const, directoryConnectionId: 'dir' },
      false,
      true,
    ],
  ])('%s → can activate: %s', (_, values, isDefault, expected) => {
    expect(meetsPolicyRequirements(policyRequirements(values, domains, isDefault))).toBe(expected);
  });
});

describe('isDomainName', () => {
  it.each([
    ['acme.com', true],
    ['  @Sub.Acme.co.uk ', true],
    ['acme', false],
    ['-acme.com', false],
    ['acme..com', false],
    ['https://acme.com', false],
  ])('%s → %s', (value, expected) => {
    expect(isDomainName(value)).toBe(expected);
  });
});
