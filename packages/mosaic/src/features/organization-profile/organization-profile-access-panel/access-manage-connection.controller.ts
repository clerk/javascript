import { useState } from 'react';

import { useForm } from '../../../components/form';
import { useNow } from '../../../hooks/use-now';
import { usePendingAction } from '../../../hooks/use-pending-action';
import { useLocale, useMessages } from '../../../localization';
import { formatDate } from '../../../utils/format-date';
import type { AccessConnection, AccessManageConnectionData, ConnectionTestResult } from './access.types';
import { isServiceAccountFile } from './access.utils';

interface TestRun {
  id: string;
  date: Date;
  result: ConnectionTestResult;
}

function appendTestRun(current: TestRun[], result: ConnectionTestResult, now: Date): TestRun[] {
  const id = result.id ?? String(current.length);
  const date = new Date(result.createdAt ?? now.getTime());
  return [{ id, date, result }, ...current.filter(item => item.id !== id)];
}

export function useAccessManageConnectionController({
  data,
  connection,
  onClose,
}: {
  data: AccessManageConnectionData;
  connection: AccessConnection;
  onClose: () => void;
}) {
  const m = useMessages('organizationProfile').access;
  const roleNames = useMessages('roles');
  const locale = useLocale();
  const now = useNow();

  const [editingSettings, setEditingSettings] = useState(false);
  const [token, setToken] = useState('');
  const [testUrl, setTestUrl] = useState('');
  const [latest, setLatest] = useState<ConnectionTestResult | null>(null);
  const [history, setHistory] = useState<TestRun[]>([]);
  const actions = usePendingAction<'token' | 'start' | 'enable' | 'test'>({ errorFallback: m.testError });

  const form = useForm({
    initialValues: connection.configuration,
    fields: {
      serviceAccountFile: {
        validateAsync: async file =>
          file && !(await isServiceAccountFile(file)) ? { type: 'error', message: m.invalidKey } : undefined,
      },
    },
    canSubmit: values => !actions.isPending && Boolean(values.name.trim()),
    onSubmit: async values => {
      if (!form.isDirty) {
        return false;
      }
      const save = connection.kind === 'sso' ? data.onSaveSso : data.onSaveDirectory;
      if (!save) {
        return false;
      }
      await save({ ...values, name: values.name.trim() }, connection.id);
      return true;
    },
    onSuccess: saved => {
      if (saved) {
        onClose();
      }
    },
    errorFallback: m.saveError,
  });

  const testing = actions.pendingKey === 'test';
  const pending = form.isSubmitting || actions.isPending;
  const result = latest ?? undefined;
  const configuredGroupRoles = {
    ...connection.configuration.groupRoles,
    ...form.values.groupRoles,
  };
  const groups = [...new Set([...Object.keys(configuredGroupRoles), ...(result?.groups ?? [])])];

  const roles = [
    ...(data.roles ?? []).map(role => ({
      value: role.key,
      label: roleNames[role.key] ?? role.name,
    })),
    { value: 'none', label: m.none },
  ];

  const defaultRoleLabel = data.defaultRoleKey
    ? (roleNames[data.defaultRoleKey] ??
      data.roles?.find(role => role.key === data.defaultRoleKey)?.name ??
      data.defaultRoleKey)
    : undefined;

  return {
    connection,
    form,
    pending,
    testing,
    editingSettings,
    token,
    testUrl,
    result,
    roles,
    defaultRoleLabel,
    canManageDirectoryRoles: Boolean(data.canManageDirectoryRoles),
    roleRows: form.values.syncGroups
      ? groups.map((group, index) => ({
          group,
          priority: index + 1,
          value: configuredGroupRoles[group] ?? result?.groupRoles?.[group] ?? 'none',
        }))
      : [],
    runs: history.map(run => ({
      id: run.id,
      date: formatDate(run.date, locale),
      detail: run.result.email,
      success: run.result.success,
    })),
    error: actions.error,
    canGenerateToken: data.directoryReadyToRotate !== false,
    generatingToken: actions.pendingKey === 'token',
    onClose: () => {
      if (!pending) {
        onClose();
      }
    },
    onEditSettings: () => setEditingSettings(open => !open),
    onModeChange: (value: string) => {
      if (value === 'metadata' || value === 'file' || value === 'manual') {
        form.setValue('mode', value);
      }
    },
    onStartTest:
      data.onStartSsoTest && connection.kind === 'sso'
        ? () => {
            const start = data.onStartSsoTest;
            if (start && !pending) {
              void actions.run('start', async () => {
                setTestUrl(await start(connection.id));
                setLatest(null);
              });
            }
          }
        : undefined,
    onTest: () => {
      if (pending) {
        return;
      }
      void actions.run('test', async () => {
        const testResult =
          connection.kind === 'sso'
            ? await data.onTestSso?.(connection.id)
            : await data.onTestDirectory?.(form.values, connection.id);
        if (!testResult) {
          return;
        }
        setLatest(testResult);
        if (!testResult.pending) {
          setHistory(current => appendTestRun(current, testResult, now));
        }
      });
    },
    onEnable:
      connection.kind === 'sso' && connection.status === 'inactive' && data.onEnableSso
        ? () => {
            const enable = data.onEnableSso;
            if (enable && !pending) {
              void actions.run(
                'enable',
                async () => {
                  await enable(connection.id);
                  onClose();
                },
                { errorFallback: m.saveError },
              );
            }
          }
        : undefined,
    onGenerateToken: () => {
      if (connection.kind !== 'directory' || pending) {
        return;
      }
      void actions.run(
        'token',
        async () => {
          const rotated = await data.onRotateDirectoryToken?.(connection.id);
          if (rotated !== undefined) {
            setToken(rotated);
          }
        },
        { errorFallback: m.rotateTokenError },
      );
    },
  };
}

export type AccessManageConnectionController = ReturnType<typeof useAccessManageConnectionController>;
