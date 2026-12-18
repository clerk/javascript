import {
  __experimental_useOrganizationAccessPolicies,
  __internal_useOrganizationDirectories,
  __internal_useOrganizationDomains,
  __internal_useOrganizationSSOConnections,
} from '@clerk/shared/react';
import type { OrganizationAccessDomainOwnership, OrganizationAccessPolicyResource } from '@clerk/shared/types';

import { save } from '../../../utils/errors';
import { buildPolicyParams } from './access-policy-form.utils';
import {
  DEFAULT_ACCESS_PAGE_SIZE,
  getEnabledEmailEnrollmentModes,
  getOwnedDomains,
  policyUnavailable,
  toPolicy,
  useAccessCapabilities,
} from './organization-profile-access-panel.model';
import type { AccessPolicy, PolicyManageModel } from './organization-profile-access-panel.types';

export function useAccessPolicyFormModel(): PolicyManageModel | null {
  const {
    organization,
    environment,
    canAccess,
    canReadPolicies,
    canManageDomains,
    canConfigureSso,
    canConfigureDirectorySync,
  } = useAccessCapabilities();

  const activePolicies = __experimental_useOrganizationAccessPolicies({
    status: 'active',
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canReadPolicies,
  });

  const draftPolicies = __experimental_useOrganizationAccessPolicies({
    status: 'draft',
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canReadPolicies,
  });

  const ssoConnections = __internal_useOrganizationSSOConnections({
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canConfigureSso,
  });

  const directories = __internal_useOrganizationDirectories({
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canConfigureDirectorySync,
  });

  const domainsQuery = __internal_useOrganizationDomains({
    enabled: canAccess && canConfigureSso && typeof organization?.getDomains === 'function',
    keepPreviousData: false,
    enrollmentMode: 'enterprise_sso',
  });

  if (
    !organization ||
    !(canManageDomains || canConfigureSso) ||
    typeof organization.createAccessPolicy !== 'function'
  ) {
    return null;
  }

  const policyPermissions = { canManageDomains, canConfigureSso };
  const allPolicyResources = [...activePolicies.data, ...draftPolicies.data];
  const ownedDomains = getOwnedDomains({
    domains: domainsQuery.data ?? [],
    policies: allPolicyResources,
  });
  const enabledEmailEnrollmentModes = getEnabledEmailEnrollmentModes(
    environment?.organizationSettings?.domains?.enrollmentModes,
  );

  const revalidatePolicies = async () => {
    await Promise.all([
      activePolicies.revalidate(),
      draftPolicies.revalidate(),
      domainsQuery.revalidate(),
      ssoConnections.revalidate(),
      directories.revalidate(),
    ]);
  };

  const findPolicyResource = async (policyId: string): Promise<OrganizationAccessPolicyResource> => {
    const cached = allPolicyResources.find(item => item.id === policyId);
    if (cached) {
      return cached;
    }
    return organization.getAccessPolicy({ policyId });
  };

  return {
    canManageDomains,
    canConfigureSso,
    canConfigureDirectorySync,
    enabledEmailEnrollmentModes,
    ownedDomains,
    onCreate: async (values, status) => {
      let created: AccessPolicy | undefined;
      await save(async () => {
        const resource = await organization.createAccessPolicy(buildPolicyParams(values, status));
        await revalidatePolicies();
        created = toPolicy(resource, policyPermissions);
      });
      if (!created) {
        throw policyUnavailable();
      }
      return created;
    },
    onUpdate: async (policyId, values, status) => {
      let updated: AccessPolicy | undefined;
      await save(async () => {
        const resource = await findPolicyResource(policyId);
        const result = await resource.update(buildPolicyParams(values, status));
        await revalidatePolicies();
        updated = toPolicy(result, policyPermissions);
      });
      if (!updated) {
        throw policyUnavailable();
      }
      return updated;
    },
    onPrepareOwnershipVerification: async domain => {
      let result: OrganizationAccessDomainOwnership | undefined;
      await save(async () => {
        const page = await organization.prepareAccessPolicyOwnershipVerification({ domains: [domain] });
        result = page.data[0];
        if (result?.ownershipVerified) {
          await revalidatePolicies();
        }
      });
      if (!result) {
        throw policyUnavailable();
      }
      return result;
    },
    onAttemptOwnershipVerification: async domain => {
      let result: OrganizationAccessDomainOwnership | undefined;
      await save(async () => {
        const page = await organization.attemptAccessPolicyOwnershipVerification({ domains: [domain] });
        result = page.data[0];
        if (result?.ownershipVerified) {
          await revalidatePolicies();
        }
      });
      if (!result) {
        throw policyUnavailable();
      }
      return result;
    },
    onPrepareAffiliationVerification: async (policyId, domain, affiliationEmailAddress) => {
      let updated: AccessPolicy | undefined;
      await save(async () => {
        const resource = await findPolicyResource(policyId);
        const result = await resource.prepareAffiliationVerification({ domain, affiliationEmailAddress });
        updated = toPolicy(result, policyPermissions);
      });
      if (!updated) {
        throw policyUnavailable();
      }
      return updated;
    },
    onAttemptAffiliationVerification: async (policyId, domain, code) => {
      let updated: AccessPolicy | undefined;
      await save(async () => {
        const resource = await findPolicyResource(policyId);
        const result = await resource.attemptAffiliationVerification({ domain, code });
        await revalidatePolicies();
        updated = toPolicy(result, policyPermissions);
      });
      if (!updated) {
        throw policyUnavailable();
      }
      return updated;
    },
  };
}
