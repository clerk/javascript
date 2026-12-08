import { useState } from 'react';

import { useForm } from '../../../components/form';
import { usePendingAction } from '../../../hooks/use-pending-action';
import { useMessages } from '../../../localization';
import { setup } from '../../../machine/setup';
import type { DoneInvokeEvent } from '../../../machine/types';
import { useMachine } from '../../../machine/use-machine';
import { isOidcProvider, isServiceAccountFile, isSsoMetadataValid } from './access-connection-setup.utils';
import type {
  ConnectionTestRun,
  DirectoryManageModel,
  DirectoryManageSnapshot,
  DirectorySetupValues,
  SsoManageConnection,
  SsoManageModel,
  SsoMetadataMode,
  SsoSetupValues,
} from './organization-profile-access-panel.types';

export type ManageSsoFormValues = SsoSetupValues & {
  active: boolean;
};

interface SsoTestRunsLoadContext {
  load: () => Promise<ConnectionTestRun[]>;
  onLoaded: (runs: ConnectionTestRun[]) => void;
}

const { createMachine: createSsoRunsLoadMachine, fromPromise: fromSsoRunsLoadPromise } = setup<
  SsoTestRunsLoadContext,
  never
>();

const ssoRunsLoadMachine = createSsoRunsLoadMachine({
  id: 'accessManageSsoRunsLoad',
  initial: 'loading',
  context: {
    load: () => Promise.resolve([]),
    onLoaded: () => undefined,
  },
  states: {
    loading: {
      invoke: fromSsoRunsLoadPromise(ctx => ctx.load(), {
        onDone: {
          target: 'ready',
          actions: [(ctx, e) => ctx.onLoaded(e.output)],
        },
        onError: 'ready',
      }),
    },
    ready: {},
  },
});

export function useManageSsoController({
  connection,
  model,
  onBack,
}: {
  connection: SsoManageConnection;
  model: SsoManageModel;
  onBack: () => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const [editingSettings, setEditingSettings] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [testUrl, setTestUrl] = useState('');
  const [runs, setRuns] = useState<ConnectionTestRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const testAction = usePendingAction<'start' | 'refresh'>({ errorFallback: m.testError });
  const deleteAction = usePendingAction<'delete'>({ errorFallback: m.deleteError });

  useMachine(ssoRunsLoadMachine, {
    context: {
      load: () => model.onGetTestRuns(connection.id),
      onLoaded: loaded => {
        setRuns(previous => (previous.length > 0 ? previous : loaded));
        setSelectedRunId(current => current ?? loaded[0]?.id ?? null);
      },
    },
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
      await model.onSave(connection.id, { ...values, includeSettings: editingSettings });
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
  const pending = form.isSubmitting || testAction.isPending || deleteAction.isPending;

  const onStartTest = () => {
    void testAction.run('start', async () => {
      const url = await model.onStartTest(connection.id);
      setTestUrl(url);
    });
  };

  const onRefreshTest = () => {
    void testAction.run('refresh', async () => {
      const nextRuns = await model.onGetTestRuns(connection.id);
      setRuns(previous => {
        const latestChanged = nextRuns[0]?.id !== previous[0]?.id;
        setSelectedRunId(current =>
          !latestChanged && nextRuns.some(run => run.id === current) ? current : (nextRuns[0]?.id ?? null),
        );
        return nextRuns;
      });
    });
  };

  const onConfirmDelete = () => {
    void deleteAction.run('delete', async () => {
      await model.onDelete(connection.id);
      setConfirmDelete(false);
      onBack();
    });
  };

  return {
    connection,
    form,
    isOidc,
    editingSettings,
    confirmDelete,
    setConfirmDelete,
    testUrl,
    runs,
    selectedRunId,
    setSelectedRunId,
    pending,
    isStartingTest: testAction.pendingKey === 'start',
    isRefreshing: testAction.pendingKey === 'refresh',
    isDeleting: deleteAction.isPending,
    error: form.error ?? deleteAction.error,
    testError: testAction.error,
    toggleEditingSettings: () => setEditingSettings(current => !current),
    onModeChange: (mode: SsoMetadataMode) => form.setValue('mode', mode),
    onStartTest,
    onRefreshTest,
    onConfirmDelete,
  };
}

export type ManageSsoController = ReturnType<typeof useManageSsoController>;

export type ManageDirectoryFormValues = DirectorySetupValues & {
  enabled: boolean;
};

interface DirectoryLoadContext {
  snapshot: DirectoryManageSnapshot | null;
  load: () => Promise<DirectoryManageSnapshot>;
  onLoaded: (loaded: DirectoryManageSnapshot) => void;
}

type DirectoryLoadEvent = { type: 'RETRY' };

const {
  createMachine: createDirectoryLoadMachine,
  assign: assignDirectoryLoad,
  fromPromise: fromDirectoryLoadPromise,
} = setup<DirectoryLoadContext, DirectoryLoadEvent>();

const directoryLoadMachine = createDirectoryLoadMachine({
  id: 'accessManageDirectoryLoad',
  initial: 'loading',
  context: {
    snapshot: null,
    load: () => Promise.reject(new Error('load not initialized')),
    onLoaded: () => undefined,
  },
  states: {
    loading: {
      invoke: fromDirectoryLoadPromise(ctx => ctx.load(), {
        onDone: {
          target: 'ready',
          actions: [
            assignDirectoryLoad<DoneInvokeEvent<DirectoryManageSnapshot>>((_, e) => ({ snapshot: e.output })),
            (ctx, e) => ctx.onLoaded(e.output),
          ],
        },
        onError: 'error',
      }),
    },
    ready: {},
    error: {
      on: {
        RETRY: 'loading',
      },
    },
  },
});

export function useManageDirectoryController({
  enterpriseConnectionId,
  model,
  onBack,
}: {
  enterpriseConnectionId: string;
  model: DirectoryManageModel;
  onBack: () => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const [token, setToken] = useState<string | null>(null);
  const [credentialsConfigured, setCredentialsConfigured] = useState<boolean | null>(null);
  const [run, setRun] = useState<ConnectionTestRun | null>(null);
  const [groups, setGroups] = useState<Array<{ id: string; name: string }>>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const rotateAction = usePendingAction<'rotate' | 'credentials'>({ errorFallback: m.saveError });
  const testAction = usePendingAction<'refresh'>({ errorFallback: m.testError });
  const deleteAction = usePendingAction<'delete'>({ errorFallback: m.deleteError });

  const form = useForm<ManageDirectoryFormValues>({
    initialValues: {
      provider: 'okta',
      name: '',
      enterpriseConnectionId,
      subjectEmail: '',
      serviceAccountFile: null,
      syncGroups: false,
      roleMappings: [],
      enabled: true,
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
      await model.onSave(enterpriseConnectionId, values);
    },
    onSuccess: (_, values) => {
      queueMicrotask(() => {
        form.reset(values);
      });
    },
    errorFallback: m.saveError,
  });

  const [loadSnapshot, sendLoad] = useMachine(directoryLoadMachine, {
    context: {
      load: () => model.onLoad(enterpriseConnectionId),
      onLoaded: loaded => {
        setToken(loaded.directory.apiKey);
        setCredentialsConfigured(loaded.credentialsConfigured);
        setRun(loaded.testRun);
        setGroups(loaded.groups);
        form.reset({
          provider: loaded.directory.provider,
          name: loaded.directory.name,
          enterpriseConnectionId,
          subjectEmail: '',
          serviceAccountFile: null,
          syncGroups: loaded.syncGroups,
          roleMappings: loaded.roleMappings,
          enabled: loaded.enabled,
        });
      },
    },
  });

  const loadState = loadSnapshot.value;
  const snapshot = loadSnapshot.context.snapshot;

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
      const nextToken = await model.onRotateToken(enterpriseConnectionId);
      setToken(nextToken);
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
      await model.onSetCredentials(enterpriseConnectionId, {
        subjectEmail: form.values.subjectEmail,
        serviceAccountFile: form.values.serviceAccountFile,
      });
      setCredentialsConfigured(true);
      form.setValue('serviceAccountFile', null);
    });
  };

  const onRefreshTest = () => {
    void testAction.run('refresh', async () => {
      const nextRun = await model.onTest(enterpriseConnectionId);
      setRun(nextRun);
      if (nextRun.groups) {
        setGroups(nextRun.groups);
      }
    });
  };

  const onConfirmDelete = () => {
    void deleteAction.run('delete', async () => {
      await model.onDelete(enterpriseConnectionId);
      setConfirmDelete(false);
      onBack();
    });
  };

  const pending = form.isSubmitting || rotateAction.isPending || testAction.isPending || deleteAction.isPending;

  return {
    loadState,
    retryLoad: () => sendLoad({ type: 'RETRY' }),
    snapshot,
    form,
    token,
    credentialsConfigured,
    run,
    groups,
    roles: model.roles,
    defaultRoleName: snapshot?.defaultRoleName ?? model.defaultRoleName,
    canManageRoles: model.canManageRoles && model.roles.length > 0,
    confirmDelete,
    setConfirmDelete,
    pending,
    isRotating: rotateAction.isPending,
    isRefreshing: testAction.isPending,
    isDeleting: deleteAction.isPending,
    canUpdateCredentials,
    error: form.error ?? rotateAction.error ?? deleteAction.error,
    testError: testAction.error,
    setGroupRole,
    moveGroupRole,
    onRotateToken,
    onUpdateCredentials,
    onRefreshTest,
    onConfirmDelete,
  };
}

export type ManageDirectoryController = ReturnType<typeof useManageDirectoryController>;
