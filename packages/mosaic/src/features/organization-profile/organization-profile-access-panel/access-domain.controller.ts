import { useState } from 'react';

import type { UseFormResult } from '../../../components/form';
import { useForm } from '../../../components/form';
import { usePendingAction } from '../../../hooks/use-pending-action';
import { fill, useMessages } from '../../../localization';
import type { OrganizationAccessCallbacks, OrganizationAccessDomain } from './organization-profile-access-panel.types';
import { isDomainName, normalizeDomainName } from './organization-profile-access-panel.utils';

export interface AddDomainValues {
  name: string;
}

export interface AddDomainController {
  open: boolean;
  form: UseFormResult<AddDomainValues>;
  onOpen: () => void;
  onOpenChange: (open: boolean) => void;
}

export interface AddDomainControllerOptions {
  takenNames: readonly string[];
  onAddDomain: OrganizationAccessCallbacks['onAddDomain'];
  onAdded: (domain: OrganizationAccessDomain) => void;
}

export function useAddDomainController({
  takenNames,
  onAddDomain,
  onAdded,
}: AddDomainControllerOptions): AddDomainController {
  const access = useMessages('organizationProfile').access;
  const m = access.domains.addDialog;
  const [open, setOpen] = useState(false);
  const isTaken = (name: string) => takenNames.includes(normalizeDomainName(name));
  const form = useForm<AddDomainValues, OrganizationAccessDomain>({
    initialValues: { name: '' },
    fields: {
      name: {
        validate: name => {
          if (name.trim() === '') {
            return undefined;
          }
          if (!isDomainName(name)) {
            return { type: 'error', message: m.invalid };
          }
          return isTaken(name)
            ? { type: 'error', message: fill(m.duplicate, { domain: normalizeDomainName(name) }) }
            : undefined;
        },
      },
    },
    canSubmit: values => isDomainName(values.name) && !isTaken(values.name),
    errorFallback: access.errorFallback,
    onSubmit: values => onAddDomain(normalizeDomainName(values.name)),
    onSuccess: domain => {
      onAdded(domain);
      setOpen(false);
    },
  });

  return {
    open,
    form,
    onOpen: () => {
      form.reset();
      setOpen(true);
    },
    onOpenChange: next => {
      if (!next && form.isSubmitting) {
        return;
      }
      setOpen(next);
    },
  };
}

export interface DomainOwnershipController {
  open: boolean;
  domain: OrganizationAccessDomain | null;
  isChecking: boolean;
  errorMessage: string | undefined;
  onOpen: (domainId: string) => void;
  onOpenChange: (open: boolean) => void;
}

export interface DomainOwnershipControllerOptions {
  domains: readonly OrganizationAccessDomain[];
  onVerifyDomainOwnership: OrganizationAccessCallbacks['onVerifyDomainOwnership'];
}

export function useDomainOwnershipController({
  domains,
  onVerifyDomainOwnership,
}: DomainOwnershipControllerOptions): DomainOwnershipController {
  const access = useMessages('organizationProfile').access;
  const [open, setOpen] = useState(false);
  const [domainId, setDomainId] = useState<string | null>(null);
  const verify = usePendingAction({ errorFallback: access.errorFallback });
  const domain = domains.find(candidate => candidate.id === domainId) ?? null;

  return {
    open,
    domain,
    isChecking: verify.pendingKey === domainId && domainId !== null,
    errorMessage: verify.errorKey === domainId ? verify.error : undefined,
    onOpen: id => {
      setDomainId(id);
      setOpen(true);
      const target = domains.find(candidate => candidate.id === id);
      if (target && target.ownership.status !== 'verified') {
        void verify.run(id, () => onVerifyDomainOwnership(id));
      }
    },
    onOpenChange: setOpen,
  };
}
