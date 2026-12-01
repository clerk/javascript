import { useState } from 'react';

import type { UseFormResult } from '../../../components/form';
import { useForm } from '../../../components/form';
import { useMessages } from '../../../localization';
import type { ConnectionSetupEffects } from './access-connection-setup.controller';
import type { AddDomainController, DomainOwnershipController } from './access-domain.controller';
import { useAddDomainController, useDomainOwnershipController } from './access-domain.controller';
import type {
  EnterpriseConnectionKind,
  OrganizationAccessAuthentication,
  OrganizationAccessCallbacks,
  OrganizationAccessData,
  OrganizationAccessDomain,
  OrganizationAccessEnrollmentMode,
  OrganizationAccessMfa,
  OrganizationAccessPolicy,
  OrganizationAccessPolicyInput,
} from './organization-profile-access-panel.types';
import type { PolicyRequirements } from './organization-profile-access-panel.utils';
import {
  DEFAULT_REVERIFICATION_HOURS,
  meetsPolicyRequirements,
  policyRequirements,
} from './organization-profile-access-panel.utils';

export type PolicySaveIntent = 'publish' | 'draft';

export interface PolicyEditorValues {
  active: boolean;
  intent: PolicySaveIntent;
  domainIds: string[];
  authentication: OrganizationAccessAuthentication;
  ssoConnectionIds: (string | null)[];
  mfa: OrganizationAccessMfa;
  reverificationHours: number;
  enrollmentMode: OrganizationAccessEnrollmentMode;
  directoryConnectionId: string | null;
}

export type PolicyEditorData = Pick<
  OrganizationAccessData,
  'domains' | 'ssoConnections' | 'directoryConnections' | 'ssoProviders' | 'directoryProviders'
>;

export type PolicyEditorEffects = Pick<
  OrganizationAccessCallbacks,
  'onSavePolicy' | 'onAddDomain' | 'onVerifyDomainOwnership'
> &
  ConnectionSetupEffects;

export interface PolicyEditorControllerOptions {
  policy: OrganizationAccessPolicy | null;
  data: PolicyEditorData;
  effects: PolicyEditorEffects;
  onSaved: () => void;
}

export interface PolicyEditorDomainRow {
  domain: OrganizationAccessDomain;
  showOwnership: boolean;
  needsOwnership: boolean;
}

export interface PolicyEditorConnectionSlot {
  index: number;
  value: string | null;
  items: { value: string; label: string }[];
}

export interface PolicyEditorSetup {
  open: boolean;
  session: number;
  kind: EnterpriseConnectionKind;
  onSaved: (connectionId: string) => void;
  onClose: () => void;
}

export interface PolicyEditorController {
  mode: 'add' | 'manage';
  isDefault: boolean;
  form: UseFormResult<PolicyEditorValues>;
  data: PolicyEditorData;
  domains: PolicyEditorDomainRow[];
  ownershipRequired: boolean;
  connectionSlots: PolicyEditorConnectionSlot[];
  directoryItems: { value: string; label: string }[];
  requirements: PolicyRequirements;
  canPublish: boolean;
  isPublishing: boolean;
  isSavingDraft: boolean;
  addDomain: AddDomainController;
  ownership: DomainOwnershipController;
  setup: PolicyEditorSetup;
  effects: PolicyEditorEffects;
  onActiveChange: (active: boolean) => void;
  onAuthenticationChange: (authentication: OrganizationAccessAuthentication) => void;
  onMfaChange: (mfa: OrganizationAccessMfa) => void;
  onReverificationChange: (hours: number) => void;
  onEnrollmentChange: (mode: OrganizationAccessEnrollmentMode) => void;
  onDirectoryChange: (connectionId: string | null) => void;
  onConnectionChange: (index: number, connectionId: string | null) => void;
  onRemoveConnectionSlot: (index: number) => void;
  onRemoveDomain: (domainId: string) => void;
  onAddConnection: (kind: EnterpriseConnectionKind) => void;
  onSubmit: (event: { preventDefault: () => void }) => void;
  onSaveDraft: () => void;
}

function initialValues(policy: OrganizationAccessPolicy | null): PolicyEditorValues {
  return {
    active: policy ? policy.status === 'active' : true,
    intent: 'publish',
    domainIds: policy?.domainIds ?? [],
    authentication: policy?.authentication ?? 'default',
    ssoConnectionIds: policy && policy.ssoConnectionIds.length > 0 ? policy.ssoConnectionIds : [null],
    mfa: policy?.mfa ?? 'optional',
    reverificationHours: policy?.reverificationHours ?? DEFAULT_REVERIFICATION_HOURS,
    enrollmentMode: policy?.enrollmentMode ?? 'manual_invitation',
    directoryConnectionId: policy?.directoryConnectionId ?? null,
  };
}

function selectedConnections(values: Pick<PolicyEditorValues, 'ssoConnectionIds'>): string[] {
  return values.ssoConnectionIds.filter((id): id is string => id !== null);
}

export function toPolicyInput(values: PolicyEditorValues): OrganizationAccessPolicyInput {
  const status = values.intent === 'draft' ? 'draft' : values.active ? 'active' : 'inactive';
  return {
    status,
    domainIds: values.domainIds,
    authentication: values.authentication,
    ssoConnectionIds: values.authentication === 'sso' ? selectedConnections(values) : [],
    mfa: values.mfa,
    reverificationHours: values.reverificationHours,
    enrollmentMode: values.enrollmentMode,
    directoryConnectionId: values.enrollmentMode === 'directory_sync' ? values.directoryConnectionId : null,
  };
}

export function usePolicyEditorController({
  policy,
  data,
  effects,
  onSaved,
}: PolicyEditorControllerOptions): PolicyEditorController {
  const access = useMessages('organizationProfile').access;
  const isDefault = policy?.isDefault ?? false;
  const requirementsOf = (values: PolicyEditorValues) =>
    policyRequirements({ ...values, ssoConnectionIds: selectedConnections(values) }, data.domains, isDefault);
  const canPublishValues = (values: PolicyEditorValues) =>
    !values.active || meetsPolicyRequirements(requirementsOf(values));

  const form = useForm<PolicyEditorValues, void>({
    initialValues: initialValues(policy),
    canSubmit: values => values.intent === 'draft' || canPublishValues(values),
    errorFallback: access.editor.error,
    onSubmit: values => effects.onSavePolicy(policy?.id ?? null, toPolicyInput(values)),
    onSuccess: onSaved,
  });
  const { values } = form;

  const addDomain = useAddDomainController({
    takenNames: data.domains.filter(domain => values.domainIds.includes(domain.id)).map(domain => domain.name),
    onAddDomain: effects.onAddDomain,
    onAdded: domain => {
      if (!form.values.domainIds.includes(domain.id)) {
        form.setValue('domainIds', [...form.values.domainIds, domain.id]);
      }
    },
  });
  const ownership = useDomainOwnershipController({
    domains: data.domains,
    onVerifyDomainOwnership: effects.onVerifyDomainOwnership,
  });

  const [setupState, setSetupState] = useState<{ open: boolean; session: number; kind: EnterpriseConnectionKind }>({
    open: false,
    session: 0,
    kind: 'sso',
  });

  const usesSso = values.authentication === 'sso';
  const domains = values.domainIds.flatMap(id => {
    const domain = data.domains.find(candidate => candidate.id === id);
    return domain
      ? [{ domain, showOwnership: usesSso, needsOwnership: usesSso && domain.ownership.status !== 'verified' }]
      : [];
  });
  const chosen = selectedConnections(values);
  const connectionSlots = values.ssoConnectionIds.map((value, index) => ({
    index,
    value,
    items: data.ssoConnections
      .filter(connection => connection.id === value || !chosen.includes(connection.id))
      .map(connection => ({ value: connection.id, label: connection.name })),
  }));
  const isSubmitting = form.isSubmitting;

  const setConnectionIds = (ids: (string | null)[]) => form.setValue('ssoConnectionIds', ids.length > 0 ? ids : [null]);

  return {
    mode: policy ? 'manage' : 'add',
    isDefault,
    form,
    data,
    domains,
    ownershipRequired: domains.some(row => row.needsOwnership),
    connectionSlots,
    directoryItems: data.directoryConnections.map(connection => ({ value: connection.id, label: connection.name })),
    requirements: requirementsOf(values),
    canPublish: canPublishValues(values),
    isPublishing: isSubmitting && values.intent === 'publish',
    isSavingDraft: isSubmitting && values.intent === 'draft',
    addDomain,
    ownership,
    setup: {
      ...setupState,
      onSaved: connectionId => {
        if (setupState.kind === 'sso') {
          const slots = form.values.ssoConnectionIds;
          const empty = slots.indexOf(null);
          setConnectionIds(
            empty === -1 ? [...slots, connectionId] : slots.map((id, index) => (index === empty ? connectionId : id)),
          );
          form.setValue('authentication', 'sso');
          return;
        }
        form.setValue('directoryConnectionId', connectionId);
        form.setValue('enrollmentMode', 'directory_sync');
      },
      onClose: () => setSetupState(current => ({ ...current, open: false })),
    },
    effects,
    onActiveChange: active => form.setValue('active', active),
    onAuthenticationChange: authentication => form.setValue('authentication', authentication),
    onMfaChange: mfa => form.setValue('mfa', mfa),
    onReverificationChange: hours => form.setValue('reverificationHours', hours),
    onEnrollmentChange: mode => form.setValue('enrollmentMode', mode),
    onDirectoryChange: connectionId => form.setValue('directoryConnectionId', connectionId),
    onConnectionChange: (index, connectionId) =>
      setConnectionIds(form.values.ssoConnectionIds.map((id, slot) => (slot === index ? connectionId : id))),
    onRemoveConnectionSlot: index => setConnectionIds(form.values.ssoConnectionIds.filter((_, slot) => slot !== index)),
    onRemoveDomain: domainId =>
      form.setValue(
        'domainIds',
        form.values.domainIds.filter(id => id !== domainId),
      ),
    onAddConnection: kind => setSetupState(current => ({ open: true, session: current.session + 1, kind })),
    onSubmit: event => {
      form.setValue('intent', 'publish');
      form.handleSubmit(event);
    },
    onSaveDraft: () => {
      form.setValue('intent', 'draft');
      form.submit();
    },
  };
}
