import type { OrganizationSettingsResource } from '@clerk/shared/types';

/**
 * Whether users can request to join an Organization through their email
 * domain: Verified Domains, or Access & Onboarding's access policies, which
 * enroll without them.
 */
export const membershipRequestsEnabled = (organizationSettings: OrganizationSettingsResource | undefined): boolean =>
  Boolean(organizationSettings?.domains?.enabled || organizationSettings?.__internal_accessAndOnboardingEnabled);
