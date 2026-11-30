import { useRef } from 'react';

import { useForm } from '../../../components/form';
import { useListRemovalFocus } from '../../../hooks/use-list-removal-focus';
import { useMessages } from '../../../localization';
import type { AccessConnection, AccessPolicy, AccessPolicyEditorData } from './access.types';
import { attachConnection, canActivatePolicy, canSaveDraftPolicy, newPolicy } from './access.utils';
import { useAccessDomainsController } from './access-domains.controller';

export interface UseAccessPolicyControllerParams {
  data: AccessPolicyEditorData;
  initialValues?: AccessPolicy;
  onSaved: () => void;
}

export function useAccessPolicyController({ data, initialValues, onSaved }: UseAccessPolicyControllerParams) {
  const m = useMessages('organizationProfile').access;
  const submitStatusRef = useRef<AccessPolicy['status'] | null>(null);
  const addSsoRef = useRef<HTMLButtonElement | null>(null);

  const form = useForm<AccessPolicy, AccessPolicy['status']>({
    initialValues: initialValues ?? newPolicy(),
    canSubmit: values => canSaveDraftPolicy(values, data.connections),
    onSubmit: async values => {
      const targetStatus = submitStatusRef.current ?? values.status;
      submitStatusRef.current = null;
      await data.onSavePolicy({ ...values, status: targetStatus });
      return targetStatus;
    },
    onSuccess: savedStatus => {
      form.setValue('status', savedStatus);
      onSaved();
    },
    errorFallback: m.saveError,
  });

  const domains = useAccessDomainsController({
    data,
    policy: form.values,
    isSubmitting: form.isSubmitting,
    onDomainsChange: next => form.setValue('domains', next),
  });

  const ssoRemoval = useListRemovalFocus({
    ids: form.values.ssoConnectionIds,
    fallback: () => addSsoRef.current,
    onRemove: form.isSubmitting
      ? undefined
      : id => {
          const remaining = form.values.ssoConnectionIds.filter(value => value !== id);
          form.setValue('ssoConnectionIds', remaining);
          const selectedDirectory = data.connections.find(
            connection => connection.id === form.values.directoryConnectionId && connection.kind === 'directory',
          );
          if (selectedDirectory && !remaining.includes(selectedDirectory.configuration.ssoConnectionId)) {
            form.setValue('directoryConnectionId', null);
          }
        },
  });

  const canSaveDraft = canSaveDraftPolicy(form.values, data.connections);
  const canActivate =
    form.values.status === 'inactive' ? canSaveDraft : canActivatePolicy(form.values, data.connections);

  return {
    form,
    domains,
    ssoRemoval,
    registerAddSso: (element: HTMLButtonElement | null) => {
      addSsoRef.current = element;
    },
    onRemoveSso: (id: string) => {
      void ssoRemoval.remove(id).then(() => ssoRemoval.finalFocus()?.focus());
    },
    availableSsoConnections: data.connections.filter(
      connection => connection.kind === 'sso' && !form.values.ssoConnectionIds.includes(connection.id),
    ),
    availableDirectoryConnections: data.connections.filter(
      connection =>
        connection.kind === 'directory' &&
        (form.values.ssoConnectionIds.includes(connection.configuration.ssoConnectionId) ||
          connection.id === form.values.directoryConnectionId),
    ),
    canSaveDraft,
    canActivate,
    onSaveDraft: () => {
      submitStatusRef.current = 'draft';
      form.submit();
    },
    onActivate: () => {
      submitStatusRef.current = form.values.status === 'inactive' ? 'inactive' : 'active';
      form.submit();
    },
    onAttachSso: (id: string) => {
      form.setValue('ssoConnectionIds', [...new Set([...form.values.ssoConnectionIds, id])]);
    },
    onReplaceSso: (currentId: string, nextId: string) => {
      const nextIds = form.values.ssoConnectionIds.map(value => (value === currentId ? nextId : value));
      form.setValue('ssoConnectionIds', nextIds);
      const selectedDirectory = data.connections.find(
        connection => connection.id === form.values.directoryConnectionId && connection.kind === 'directory',
      );
      if (selectedDirectory && !nextIds.includes(selectedDirectory.configuration.ssoConnectionId)) {
        form.setValue('directoryConnectionId', null);
      }
    },
    onSelectDirectory: (id: string | null) => {
      form.setValue('directoryConnectionId', id);
      if (!id) {
        return;
      }
      const directory = data.connections.find(connection => connection.id === id && connection.kind === 'directory');
      if (directory) {
        const next = attachConnection(form.values, directory);
        form.setValue('ssoConnectionIds', next.ssoConnectionIds);
      }
    },
    onAuthenticationChange: (value: AccessPolicy['authentication']) => {
      form.setValue('authentication', value);
      if (value === 'default' && form.values.enrollment === 'directory') {
        form.setValue('enrollment', 'invitation');
      }
    },
    onEnrollmentChange: (value: AccessPolicy['enrollment']) => {
      form.setValue('enrollment', value);
    },
    onStatusChange: (active: boolean) => {
      form.setValue('status', active ? 'active' : 'inactive');
    },
    reset: (policy: AccessPolicy) => {
      submitStatusRef.current = null;
      form.reset(policy);
    },
    attachCompletedConnection: (connection: AccessConnection) => {
      const next = attachConnection(form.values, connection);
      form.setValue('ssoConnectionIds', next.ssoConnectionIds);
      form.setValue('directoryConnectionId', next.directoryConnectionId);
    },
  };
}

export type AccessPolicyController = ReturnType<typeof useAccessPolicyController>;
