import { useMemo, useRef, useState } from 'react';

import { useForm } from '../../../components/form';
import { usePendingAction } from '../../../hooks/use-pending-action';
import { fill, useMessages } from '../../../localization';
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
  OrganizationAccessDomainOwnership,
  PolicyManageModel,
} from './organization-profile-access-panel.types';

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
  const submitStatusRef = useRef<AccessPolicyStatus>('active');
  const [submittingStatus, setSubmittingStatus] = useState<AccessPolicyStatus | null>(null);

  const [addDomainOpen, setAddDomainOpen] = useState(false);

  const [ownershipDomain, setOwnershipDomain] = useState<string | null>(null);
  const [ownershipChallenge, setOwnershipChallenge] = useState<OrganizationAccessDomainOwnership | null>(null);
  const [ownershipNoticeError, setOwnershipNoticeError] = useState<string | undefined>(undefined);
  const ownershipAction = usePendingAction<'prepare' | 'attempt'>({ errorFallback: m.verifyError });

  const [associationDomain, setAssociationDomain] = useState<string | null>(null);
  const [associationStep, setAssociationStep] = useState<'email' | 'code'>('email');
  const [associationEmail, setAssociationEmail] = useState('');
  const associationResendAction = usePendingAction<'resend'>({ errorFallback: m.verifyError });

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
    canSubmit: values => {
      const effectiveStatus: AccessPolicyStatus =
        values.authKind === 'default'
          ? 'active'
          : mode === 'manage'
            ? values.active
              ? 'active'
              : 'draft'
            : submitStatusRef.current;
      return canSavePolicy(values, effectiveStatus, connections);
    },
    onSubmit: async values => {
      const targetStatus: AccessPolicyStatus =
        values.authKind === 'default'
          ? 'active'
          : mode === 'manage'
            ? values.active
              ? 'active'
              : 'draft'
            : submitStatusRef.current;

      setSubmittingStatus(targetStatus);
      try {
        if (mode === 'manage' && policy) {
          return await model.onUpdate(policy.id, values, targetStatus);
        }
        return await model.onCreate(values, targetStatus);
      } finally {
        setSubmittingStatus(null);
      }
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

  const associationEmailForm = useForm<{ email: string }>({
    initialValues: { email: '' },
    fields: {
      email: {
        validate: value => {
          const trimmed = value.trim().toLowerCase();
          if (!trimmed || !associationDomain) {
            return undefined;
          }
          if (!trimmed.endsWith(`@${associationDomain}`) || trimmed.length <= associationDomain.length + 1) {
            return { type: 'error', message: fill(m.emailDomainMismatch, { domain: associationDomain }) };
          }
          return undefined;
        },
      },
    },
    canSubmit: values => {
      const trimmed = values.email.trim().toLowerCase();
      return Boolean(
        associationDomain && trimmed.endsWith(`@${associationDomain}`) && trimmed.length > associationDomain.length + 1,
      );
    },
    onSubmit: async values => {
      if (!policy || !associationDomain) {
        return;
      }
      const trimmed = values.email.trim().toLowerCase();
      await model.onPrepareAffiliationVerification(policy.id, associationDomain, trimmed);
      setAssociationEmail(trimmed);
    },
    onSuccess: () => {
      setAssociationStep('code');
    },
    errorFallback: m.verifyError,
  });

  const associationCodeForm = useForm<{ code: string }, AccessPolicy | undefined>({
    initialValues: { code: '' },
    canSubmit: values => values.code.trim().length === 6,
    onSubmit: async values => {
      if (!policy || !associationDomain) {
        return undefined;
      }
      return model.onAttemptAffiliationVerification(policy.id, associationDomain, values.code.trim());
    },
    onSuccess: updated => {
      if (updated) {
        onPolicyUpdated?.(updated);
        form.setValue(
          'domains',
          form.values.domains.map(item =>
            item.name === associationDomain ? { ...item, affiliationVerified: true } : item,
          ),
        );
      }
      setAssociationDomain(null);
      setAssociationStep('email');
      queueMicrotask(() => {
        associationEmailForm.reset();
        associationCodeForm.reset();
      });
    },
    errorFallback: m.verifyError,
  });

  const allAvailableSso = getAvailableSsoConnections(connections, taken.connectionIds, []);
  const availableDirectories = getAvailableDirectories(connections, taken.directoryIds, form.values.connectionIds);

  const canSelectSso = model.canConfigureSso || policy?.enrollmentMode === 'sso';
  const canSelectDirectory = model.canConfigureDirectorySync || Boolean(policy?.authentication?.directories.length);
  const canVerifyOwnership = canManageDomains;
  const savedPolicyDomainSet = useMemo(
    () => new Set((policy?.domains ?? []).map(domain => normalizeDomain(domain.name))),
    [policy?.domains],
  );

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

  const openOwnershipDialog = (domainName: string) => {
    setOwnershipDomain(domainName);
    setOwnershipChallenge(null);
    setOwnershipNoticeError(undefined);
    void ownershipAction.run('prepare', async () => {
      const challenge = await model.onPrepareOwnershipVerification(domainName);
      setOwnershipChallenge(challenge);
      if (challenge.ownershipVerified) {
        onDomainOwned?.(domainName);
        form.setValue(
          'domains',
          form.values.domains.map(item => (item.name === domainName ? { ...item, ownershipVerified: true } : item)),
        );
        setOwnershipDomain(null);
      }
    });
  };

  const closeOwnershipDialog = () => {
    if (ownershipAction.isPending) {
      return;
    }
    setOwnershipDomain(null);
    setOwnershipChallenge(null);
    setOwnershipNoticeError(undefined);
  };

  const attemptOwnership = () => {
    if (!ownershipDomain) {
      return;
    }
    setOwnershipNoticeError(undefined);
    void ownershipAction.run('attempt', async () => {
      const result = await model.onAttemptOwnershipVerification(ownershipDomain);
      setOwnershipChallenge(result);
      if (result.ownershipVerified) {
        onDomainOwned?.(ownershipDomain);
        form.setValue(
          'domains',
          form.values.domains.map(item =>
            item.name === ownershipDomain ? { ...item, ownershipVerified: true } : item,
          ),
        );
        setOwnershipDomain(null);
      } else {
        setOwnershipNoticeError(m.ownershipNotVerifiedYet);
      }
    });
  };

  const openAssociationDialog = (domainName: string) => {
    setAssociationDomain(domainName);
    setAssociationStep('email');
    setAssociationEmail('');
    associationEmailForm.reset();
    associationCodeForm.reset();
  };

  const closeAssociationDialog = () => {
    if (associationEmailForm.isSubmitting || associationCodeForm.isSubmitting || associationResendAction.isPending) {
      return;
    }
    setAssociationDomain(null);
    setAssociationStep('email');
  };

  const resendAssociationCode = () => {
    if (!policy || !associationDomain || !associationEmail) {
      return;
    }
    void associationResendAction.run('resend', async () => {
      await model.onPrepareAffiliationVerification(policy.id, associationDomain, associationEmail);
    });
  };

  const submitAs = (status: AccessPolicyStatus) => {
    submitStatusRef.current = status;
    form.submit();
  };

  const unverifiedOwnershipDomain = form.values.domains.find(item => !item.ownershipVerified)?.name ?? null;
  const unverifiedAssociationDomain =
    form.values.domains.find(item => !item.affiliationVerified && savedPolicyDomainSet.has(normalizeDomain(item.name)))
      ?.name ?? null;

  const canSaveDraft = canSavePolicy(form.values, 'draft', connections);
  const canActivate = canSavePolicy(form.values, 'active', connections);
  const manageStatus: AccessPolicyStatus =
    form.values.authKind === 'sso' ? (form.values.active ? 'active' : 'draft') : 'active';
  const isManageDirty = draft ? !arePolicyFormValuesEqual(form.values, baseInitialValues) : form.isDirty;
  const canSaveManage = isManageDirty && canSavePolicy(form.values, manageStatus, connections);

  const chosenConnections = selectedConnectionIds(form.values);
  const hasMoreConnections = getAvailableSsoConnections(connections, taken.connectionIds, chosenConnections).length > 0;
  const inactiveSelectedConnection = hasInactiveSelectedConnection(form.values, connections);

  const pending = form.isSubmitting || ownershipAction.isPending;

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
    ownership: {
      canVerify: canVerifyOwnership,
      domain: ownershipDomain,
      challenge: ownershipChallenge,
      isLoading: ownershipAction.pendingKey === 'prepare',
      isAttempting: ownershipAction.pendingKey === 'attempt',
      error: ownershipNoticeError ?? ownershipAction.error,
      onOpen: openOwnershipDialog,
      onClose: closeOwnershipDialog,
      onAttempt: attemptOwnership,
    },
    association: {
      canVerify: mode === 'manage' && Boolean(policy?.id) && canManageDomains,
      canVerifyDomain: (domainName: string) =>
        mode === 'manage' &&
        Boolean(policy?.id) &&
        canManageDomains &&
        savedPolicyDomainSet.has(normalizeDomain(domainName)),
      domain: associationDomain,
      step: associationStep,
      email: associationEmail,
      emailForm: associationEmailForm,
      codeForm: associationCodeForm,
      isResending: associationResendAction.isPending,
      resendError: associationResendAction.error,
      onOpen: openAssociationDialog,
      onClose: closeAssociationDialog,
      onBackToEmail: () => setAssociationStep('email'),
      onResend: resendAssociationCode,
    },
  };
}

export type AccessPolicyFormController = ReturnType<typeof useAccessPolicyFormController>;
