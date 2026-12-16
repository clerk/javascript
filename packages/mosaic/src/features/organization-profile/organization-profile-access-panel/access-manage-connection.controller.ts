import { useState } from 'react';

import { useConfirmController } from '../../../blocks/confirm';
import { useForm } from '../../../components/form';
import { usePendingAction } from '../../../hooks/use-pending-action';
import { useMessages } from '../../../localization';
import { isOidcProvider, isServiceAccountFile, isSsoMetadataValid } from './access-connection-setup.utils';
import type {
  DirectoryManageScreenModel,
  DirectorySetupValues,
  SsoManageScreenModel,
  SsoMetadataMode,
  SsoSetupValues,
} from './organization-profile-access-panel.types';

export type ManageSsoFormValues = SsoSetupValues & {
  active: boolean;
};

export function useManageSsoController({ model, onBack }: { model: SsoManageScreenModel; onBack: () => void }) {
  const m = useMessages('organizationProfile').access.setup;
  const { connection, runs } = model;
  const [editingSettings, setEditingSettings] = useState(false);
  const [testUrl, setTestUrl] = useState('');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const testAction = usePendingAction<'start' | 'refresh'>({ errorFallback: m.testError });
  const deleteConfirm = useConfirmController({
    onConfirm: async () => {
      await model.onDelete();
      onBack();
    },
    errorFallback: m.deleteError,
  });

  const initialValues: ManageSsoFormValues = {
    provider: connection.provider,
    name: connection.name,
    domain: connection.domains[0] ?? '',
    mode: connection.mode,
    metadataUrl: connection.metadataUrl,
    metadataFile: null,
    signOnUrl: connection.signOnUrl,
    tokenUrl: connection.tokenUrl,
    userInfoUrl: connection.userInfoUrl,
    issuer: connection.issuer,
    certificate: '',
    clientId: connection.clientId,
    clientSecret: '',
    active: connection.active,
  };

  const form = useForm<ManageSsoFormValues>({
    initialValues,
    canSubmit: values =>
      editingSettings
        ? isSsoMetadataValid(values, { isEditing: true, hasCertificate: connection.hasCertificate })
        : Boolean(values.name.trim()),
    onSubmit: async values => {
      await model.onSave({ ...values, includeSettings: editingSettings });
    },
    onSuccess: (_, values) => {
      const nextMode = values.mode === 'file' ? connection.mode : values.mode;
      queueMicrotask(() => {
        form.reset({
          ...values,
          mode: nextMode,
          metadataFile: null,
          certificate: '',
          clientSecret: '',
        });
      });
      setEditingSettings(false);
    },
    errorFallback: m.saveError,
  });

  const isOidc = isOidcProvider(connection.provider);
  const pending = form.isSubmitting || testAction.isPending || deleteConfirm.isPending;

  const onStartTest = () => {
    void testAction.run('start', async () => {
      const url = await model.onStartTest();
      setTestUrl(url);
    });
  };

  const onRefreshTest = () => {
    void testAction.run('refresh', async () => {
      await model.onRefreshTest();
      setSelectedRunId(null);
    });
  };

  const resolvedSelectedRunId =
    selectedRunId && runs.some(run => run.id === selectedRunId) ? selectedRunId : (runs[0]?.id ?? null);

  return {
    connection,
    form,
    isOidc,
    editingSettings,
    deleteConfirm,
    testUrl,
    runs,
    selectedRunId: resolvedSelectedRunId,
    setSelectedRunId,
    pending,
    isStartingTest: testAction.pendingKey === 'start',
    isRefreshing: testAction.pendingKey === 'refresh',
    error: form.error,
    testError: testAction.error,
    toggleEditingSettings: () => setEditingSettings(current => !current),
    onModeChange: (mode: SsoMetadataMode) => form.setValue('mode', mode),
    onStartTest,
    onRefreshTest,
  };
}

export type ManageSsoController = ReturnType<typeof useManageSsoController>;

export type ManageDirectoryFormValues = DirectorySetupValues & {
  enabled: boolean;
};

export type ReadyDirectoryManageModel = Extract<DirectoryManageScreenModel, { status: 'ready' }>;

export function useManageDirectoryController({
  model,
  onBack,
}: {
  model: ReadyDirectoryManageModel;
  onBack: () => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const { snapshot } = model;
  const [rotatedToken, setRotatedToken] = useState<string | null>(null);

  const rotateAction = usePendingAction<'rotate' | 'credentials'>({ errorFallback: m.saveError });
  const testAction = usePendingAction<'refresh'>({ errorFallback: m.testError });
  const deleteConfirm = useConfirmController({
    onConfirm: async () => {
      await model.onDelete();
      onBack();
    },
    errorFallback: m.deleteError,
  });

  const form = useForm<ManageDirectoryFormValues>({
    initialValues: {
      provider: snapshot.directory.provider,
      name: snapshot.directory.name,
      enterpriseConnectionId: snapshot.directory.enterpriseConnectionId,
      subjectEmail: '',
      serviceAccountFile: null,
      syncGroups: snapshot.syncGroups,
      roleMappings: snapshot.roleMappings,
      enabled: snapshot.enabled,
    },
    fields: {
      serviceAccountFile: {
        validateAsync: async file => {
          if (!file) {
            return undefined;
          }
          return (await isServiceAccountFile(file)) ? undefined : { type: 'error', message: m.invalidServiceAccount };
        },
      },
    },
    onSubmit: async values => {
      await model.onSave(values);
    },
    onSuccess: (_, values) => {
      queueMicrotask(() => {
        form.reset(values);
      });
    },
    errorFallback: m.saveError,
  });

  const setGroupRole = (groupId: string, roleKey: string) => {
    const current = form.values.roleMappings;
    if (!roleKey) {
      form.setValue(
        'roleMappings',
        current.filter(mapping => mapping.groupId !== groupId),
      );
      return;
    }
    const exists = current.some(mapping => mapping.groupId === groupId);
    form.setValue(
      'roleMappings',
      exists
        ? current.map(mapping => (mapping.groupId === groupId ? { ...mapping, roleKey } : mapping))
        : [...current, { groupId, roleKey }],
    );
  };

  const moveGroupRole = (from: number, to: number) => {
    const current = form.values.roleMappings;
    if (from === to || from < 0 || to < 0 || from >= current.length || to >= current.length) {
      return;
    }
    const next = current.slice();
    const [moved] = next.splice(from, 1);
    if (!moved) {
      return;
    }
    next.splice(to, 0, moved);
    form.setValue('roleMappings', next);
  };

  const onRotateToken = () => {
    void rotateAction.run('rotate', async () => {
      const nextToken = await model.onRotateToken();
      setRotatedToken(nextToken);
    });
  };

  const canUpdateCredentials = Boolean(
    form.values.serviceAccountFile &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.values.subjectEmail.trim()) &&
    form.fields.serviceAccountFile.feedback?.type !== 'error' &&
    !form.fields.serviceAccountFile.isValidating,
  );

  const onUpdateCredentials = () => {
    if (!canUpdateCredentials) {
      return;
    }
    void rotateAction.run('credentials', async () => {
      await model.onSetCredentials({
        subjectEmail: form.values.subjectEmail,
        serviceAccountFile: form.values.serviceAccountFile,
      });
      form.setValue('serviceAccountFile', null);
    });
  };

  const onRefreshTest = () => {
    void testAction.run('refresh', async () => {
      await model.onTest();
    });
  };

  const pending = form.isSubmitting || rotateAction.isPending || testAction.isPending || deleteConfirm.isPending;

  return {
    snapshot,
    form,
    token: rotatedToken ?? snapshot.directory.apiKey,
    credentialsConfigured: snapshot.credentialsConfigured,
    run: snapshot.testRun,
    groups: snapshot.groups,
    roles: model.roles,
    defaultRoleName: snapshot.defaultRoleName ?? model.defaultRoleName,
    canManageRoles: model.canManageRoles && model.roles.length > 0,
    deleteConfirm,
    pending,
    isRotating: rotateAction.isPending,
    isRefreshing: testAction.isPending,
    canUpdateCredentials,
    error: form.error ?? rotateAction.error,
    testError: testAction.error,
    setGroupRole,
    moveGroupRole,
    onRotateToken,
    onUpdateCredentials,
    onRefreshTest,
  };
}

export type ManageDirectoryController = ReturnType<typeof useManageDirectoryController>;
