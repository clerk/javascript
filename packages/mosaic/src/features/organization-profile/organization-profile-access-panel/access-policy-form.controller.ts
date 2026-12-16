import { useMemo, useState } from 'react';

import { useForm } from '../../../components/form';
import { useMessages } from '../../../localization';
import { useAssociationVerificationController } from './access-association-verification.controller';
import { useOwnershipVerificationController } from './access-ownership-verification.controller';
import {
  arePolicyFormValuesEqual,
  canSavePolicy,
  getAvailableDirectories,
  getAvailableSsoConnections,
  getTakenResourceIds,
  hasInactiveSelectedConnection,
  hasUnverifiedAssociation,
  hasUnverifiedOwnership,
  isValidDomainName,
  normalizeDomain,
  reconcilePolicyDraft,
  selectedConnectionIds,
  toPolicyFormValues,
} from './access-policy-form.utils';
import type {
  AccessConnection,
  AccessPolicy,
  AccessPolicyAuthKind,
  AccessPolicyFormValues,
  AccessPolicyStatus,
  EmailPolicyEnrollmentMode,
  PolicyManageModel,
} from './organization-profile-access-panel.types';

function resolveTargetStatus(values: AccessPolicyFormValues): AccessPolicyStatus {
  if (values.authKind === 'default') {
    return 'active';
  }
  return values.active ? 'active' : 'draft';
}

export function useAccessPolicyFormController({
  mode,
  policy,
  draft,
  allPolicies,
  connections,
  model,
  verifiedOwnedDomains,
  onDomainOwned,
  onBack,
  onPolicyUpdated,
}: {
  mode: 'add' | 'manage';
  policy?: AccessPolicy;
  draft?: AccessPolicyFormValues;
  allPolicies: AccessPolicy[];
  connections: AccessConnection[];
  model: PolicyManageModel;
  verifiedOwnedDomains?: string[];
  onDomainOwned?: (domain: string) => void;
  onBack: () => void;
  onPolicyUpdated?: (updated: AccessPolicy) => void;
}) {
  const m = useMessages('organizationProfile').access.policy;
  const [addDomainOpen, setAddDomainOpen] = useState(false);

  const ownedDomainSet = useMemo(
    () => new Set([...model.ownedDomains, ...(verifiedOwnedDomains ?? [])].map(domain => normalizeDomain(domain))),
    [model.ownedDomains, verifiedOwnedDomains],
  );

  const taken = useMemo(() => getTakenResourceIds(allPolicies, policy?.id), [allPolicies, policy?.id]);

  const canManageDomains = model.canManageDomains ?? true;
  const canSelectDefault = canManageDomains || (mode === 'manage' && policy?.enrollmentMode !== 'sso');
  const enabledEmailEnrollmentModes = useMemo<EmailPolicyEnrollmentMode[]>(() => {
    const base = model.enabledEmailEnrollmentModes ?? ['invitation_only', 'invite_automatically', 'request_access'];
    if (
      policy &&
      (policy.enrollmentMode === 'invitation_only' ||
        policy.enrollmentMode === 'invite_automatically' ||
        policy.enrollmentMode === 'request_access') &&
      !base.includes(policy.enrollmentMode)
    ) {
      return [...base, policy.enrollmentMode];
    }
    return base;
  }, [model.enabledEmailEnrollmentModes, policy]);
  const baseInitialValues = useMemo(() => {
    const base = toPolicyFormValues(policy);
    if (mode === 'add' && !canManageDomains && model.canConfigureSso) {
      return { ...base, authKind: 'sso' as const };
    }
    if (mode === 'add' && !enabledEmailEnrollmentModes.includes(base.emailEnrollmentMode)) {
      return { ...base, emailEnrollmentMode: enabledEmailEnrollmentModes[0] ?? 'invitation_only' };
    }
    return base;
  }, [canManageDomains, enabledEmailEnrollmentModes, mode, model.canConfigureSso, policy]);

  const initialValues = useMemo(
    () => (draft ? reconcilePolicyDraft(draft, connections, taken, ownedDomainSet) : baseInitialValues),
    [baseInitialValues, connections, draft, ownedDomainSet, taken],
  );

  const form = useForm<AccessPolicyFormValues, AccessPolicy>({
    initialValues,
    canSubmit: values => canSavePolicy(values, resolveTargetStatus(values), connections),
    onSubmit: async values => {
      const targetStatus = resolveTargetStatus(values);
      if (mode === 'manage' && policy) {
        return model.onUpdate(policy.id, values, targetStatus);
      }
      return model.onCreate(values, targetStatus);
    },
    onSuccess: updated => {
      onPolicyUpdated?.(updated);
      if (mode === 'add') {
        onBack();
        return;
      }
      queueMicrotask(() => {
        form.reset(toPolicyFormValues(updated));
      });
    },
    errorFallback: m.saveError,
  });

  const addDomainForm = useForm<{ domain: string }>({
    initialValues: { domain: '' },
    fields: {
      domain: {
        validate: value => {
          const normalized = normalizeDomain(value);
          if (!normalized) {
            return undefined;
          }
          if (!isValidDomainName(normalized)) {
            return { type: 'error', message: m.invalidDomain };
          }
          if (form.values.domains.some(item => normalizeDomain(item.name) === normalized)) {
            return { type: 'error', message: m.duplicateDomain };
          }
          return undefined;
        },
      },
    },
    canSubmit: values => {
      const normalized = normalizeDomain(values.domain);
      return (
        isValidDomainName(normalized) && !form.values.domains.some(item => normalizeDomain(item.name) === normalized)
      );
    },
    onSubmit: values => {
      const normalized = normalizeDomain(values.domain);
      form.setValue('domains', [
        ...form.values.domains,
        {
          name: normalized,
          affiliationVerified: false,
          ownershipVerified: ownedDomainSet.has(normalized),
        },
      ]);
      return Promise.resolve();
    },
    onSuccess: () => {
      setAddDomainOpen(false);
      queueMicrotask(() => addDomainForm.reset());
    },
  });

  const savedPolicyDomainSet = useMemo(
    () => new Set((policy?.domains ?? []).map(domain => normalizeDomain(domain.name))),
    [policy?.domains],
  );

  const ownership = useOwnershipVerificationController({
    canVerify: canManageDomains,
    onPrepare: model.onPrepareOwnershipVerification,
    onAttempt: model.onAttemptOwnershipVerification,
    onVerified: domainName => {
      onDomainOwned?.(domainName);
      form.setValue(
        'domains',
        form.values.domains.map(item => (item.name === domainName ? { ...item, ownershipVerified: true } : item)),
      );
    },
  });

  const canVerifyAssociation = mode === 'manage' && Boolean(policy?.id) && canManageDomains;
  const association = useAssociationVerificationController({
    canVerify: canVerifyAssociation,
    canVerifyDomain: domainName => canVerifyAssociation && savedPolicyDomainSet.has(normalizeDomain(domainName)),
    onPrepare: async (domainName, emailAddress) => {
      if (!policy) {
        return;
      }
      await model.onPrepareAffiliationVerification(policy.id, domainName, emailAddress);
    },
    onAttempt: async (domainName, code) => {
      if (!policy) {
        return undefined;
      }
      return model.onAttemptAffiliationVerification(policy.id, domainName, code);
    },
    onVerified: (updated, domainName) => {
      if (updated) {
        onPolicyUpdated?.(updated);
        form.setValue(
          'domains',
          form.values.domains.map(item => (item.name === domainName ? { ...item, affiliationVerified: true } : item)),
        );
      }
    },
  });

  const allAvailableSso = getAvailableSsoConnections(connections, taken.connectionIds, []);
  const availableDirectories = getAvailableDirectories(connections, taken.directoryIds, form.values.connectionIds);

  const canSelectSso = model.canConfigureSso || policy?.enrollmentMode === 'sso';
  const canSelectDirectory = model.canConfigureDirectorySync || Boolean(policy?.authentication?.directories.length);

  const setAuthKind = (next: AccessPolicyAuthKind) => {
    form.setValue('authKind', next);
  };

  const setEmailEnrollmentMode = (next: EmailPolicyEnrollmentMode) => {
    form.setValue('emailEnrollmentMode', next);
  };

  const setSsoProvisioning = (next: 'jit' | 'directory') => {
    if (next === 'directory' && !canSelectDirectory) {
      return;
    }
    form.setValue('ssoProvisioning', next);
    const firstDirectory = availableDirectories[0];
    if (next === 'directory' && !form.values.directoryId && firstDirectory) {
      form.setValue('directoryId', firstDirectory.id);
    }
    if (next === 'jit') {
      form.setValue('directoryId', '');
    }
  };

  const setConnectionSlot = (index: number, connectionId: string) => {
    const next = [...selectedConnectionIds(form.values)];
    next[index] = connectionId;
    form.setValue('connectionIds', next);
    if (form.values.directoryId) {
      const stillValid = getAvailableDirectories(connections, taken.directoryIds, next).some(
        dir => dir.id === form.values.directoryId,
      );
      if (!stillValid) {
        form.setValue('directoryId', '');
      }
    }
  };

  const appendConnection = (connectionId: string) => {
    const current = selectedConnectionIds(form.values);
    if (current.includes(connectionId)) {
      return;
    }
    form.setValue('connectionIds', [...current, connectionId]);
  };

  const selectCreatedDirectory = (directory: { id: string; enterpriseConnectionId: string }) => {
    if (!selectedConnectionIds(form.values).includes(directory.enterpriseConnectionId)) {
      return;
    }
    form.setValue('directoryId', directory.id);
  };

  const removeConnectionSlot = (index: number) => {
    const next = selectedConnectionIds(form.values).filter((_, idx) => idx !== index);
    form.setValue('connectionIds', next);
    if (form.values.directoryId) {
      const stillValid = getAvailableDirectories(connections, taken.directoryIds, next).some(
        dir => dir.id === form.values.directoryId,
      );
      if (!stillValid) {
        form.setValue('directoryId', '');
      }
    }
  };

  const removeDomain = (domainName: string) => {
    form.setValue(
      'domains',
      form.values.domains.filter(item => item.name !== domainName),
    );
  };

  const submitAs = (status: AccessPolicyStatus) => {
    form.setValue('active', status === 'active');
    form.submit();
  };

  const submitManage = () => {
    form.submit();
  };

  const unverifiedOwnershipDomain = form.values.domains.find(item => !item.ownershipVerified)?.name ?? null;
  const unverifiedAssociationDomain =
    form.values.domains.find(item => !item.affiliationVerified && savedPolicyDomainSet.has(normalizeDomain(item.name)))
      ?.name ?? null;

  const canSaveDraft = canSavePolicy(form.values, 'draft', connections);
  const canActivate = canSavePolicy(form.values, 'active', connections);
  const manageStatus = resolveTargetStatus(form.values);
  const isManageDirty = draft ? !arePolicyFormValuesEqual(form.values, baseInitialValues) : form.isDirty;
  const canSaveManage = isManageDirty && canSavePolicy(form.values, manageStatus, connections);

  const chosenConnections = selectedConnectionIds(form.values);
  const hasMoreConnections = getAvailableSsoConnections(connections, taken.connectionIds, chosenConnections).length > 0;
  const inactiveSelectedConnection = hasInactiveSelectedConnection(form.values, connections);

  const pending = form.isSubmitting || ownership.isPending;
  const submittingStatus: AccessPolicyStatus | null = form.isSubmitting ? resolveTargetStatus(form.values) : null;

  return {
    mode,
    policy,
    form,
    pending,
    submittingStatus,
    canSelectDefault,
    canSelectSso,
    canSelectDirectory,
    enabledEmailEnrollmentModes,
    allAvailableSso,
    availableDirectories,
    hasMoreConnections,
    inactiveSelectedConnection,
    hasUnverifiedOwnership: hasUnverifiedOwnership(form.values),
    hasUnverifiedAssociation: hasUnverifiedAssociation(form.values),
    unverifiedOwnershipDomain,
    unverifiedAssociationDomain,
    selectedConnectionsCount: chosenConnections.length,
    canSaveDraft,
    canActivate,
    canSaveManage,
    getConnectionsForSlot: (slotIndex: number) =>
      getAvailableSsoConnections(connections, taken.connectionIds, chosenConnections, slotIndex),
    setAuthKind,
    setEmailEnrollmentMode,
    setSsoProvisioning,
    setConnectionSlot,
    appendConnection,
    selectCreatedDirectory,
    removeConnectionSlot,
    removeDomain,
    submitAs,
    submitManage,
    addDomain: {
      open: addDomainOpen,
      form: addDomainForm,
      onOpenChange: (next: boolean) => {
        setAddDomainOpen(next);
        if (!next) {
          addDomainForm.reset();
        }
      },
    },
    ownership,
    association,
  };
}

export type AccessPolicyFormController = ReturnType<typeof useAccessPolicyFormController>;
