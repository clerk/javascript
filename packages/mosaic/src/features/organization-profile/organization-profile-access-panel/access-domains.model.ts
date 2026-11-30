import { ClerkRuntimeError } from '@clerk/shared/error';
import { useOrganization, useSession } from '@clerk/shared/react';
import { useMemo } from 'react';

import { ORGANIZATION_PERMISSIONS } from '../../../utils/permissions';

export function useAccessDomainVerificationModel({
  onDomainVerified,
  onVerificationAttempted,
}: {
  onDomainVerified?: (domain: string) => void;
  onVerificationAttempted?: () => Promise<void>;
} = {}) {
  const { organization } = useOrganization();
  const { session } = useSession();

  const canManageDomains = session?.checkAuthorization({ permission: ORGANIZATION_PERMISSIONS.domainsManage }) ?? false;
  const canVerifyOwnership = Boolean(canManageDomains && organization?.selfServeSSOEnabled);

  const onPrepareDomain = useMemo(
    () =>
      organization && canVerifyOwnership && typeof organization.prepareAccessPolicyOwnershipVerification === 'function'
        ? async (domain: string) => {
            const { data } = await organization.prepareAccessPolicyOwnershipVerification({ domains: [domain] });
            const result = data.find(item => item.domain === domain);
            if (result?.ownershipVerified) {
              const normalized = domain.trim().toLowerCase();
              if (normalized) {
                onDomainVerified?.(normalized);
              }
              return null;
            }
            if (!result?.txtRecordName || !result.txtRecordValue) {
              throw new ClerkRuntimeError('The ownership challenge has no DNS record.', {
                code: 'access_policy_dns_record_unavailable',
              });
            }
            return { name: result.txtRecordName, value: result.txtRecordValue };
          }
        : undefined,
    [canVerifyOwnership, onDomainVerified, organization],
  );

  const onVerifyDomain = useMemo(
    () =>
      organization && canVerifyOwnership && typeof organization.attemptAccessPolicyOwnershipVerification === 'function'
        ? async (domain: string) => {
            try {
              const { data } = await organization.attemptAccessPolicyOwnershipVerification({ domains: [domain] });
              const verified = data.some(item => item.domain === domain && item.ownershipVerified);
              if (verified) {
                const normalized = domain.trim().toLowerCase();
                if (normalized) {
                  onDomainVerified?.(normalized);
                }
              }
              return verified;
            } finally {
              await onVerificationAttempted?.();
            }
          }
        : undefined,
    [canVerifyOwnership, onDomainVerified, onVerificationAttempted, organization],
  );

  return {
    onPrepareDomain,
    onVerifyDomain,
  };
}
