import { useState } from 'react';

import { usePendingAction } from '../../../hooks/use-pending-action';
import { useMessages } from '../../../localization';
import { setup } from '../../../machine/setup';
import { useMachine } from '../../../machine/use-machine';
import type { AccessConnection, AccessData, AccessPolicy, ConnectionKind } from './access.types';
import { newPolicy } from './access.utils';
import { useAccessPolicyController } from './access-policy.controller';

export type AccessSubPage = 'editor' | 'directory' | 'manageSso' | 'manageDirectory' | null;

interface AccessContext {
  ssoSetupOpen: boolean;
  attachSsoToPolicy: boolean;
  returnScreen: 'list' | 'editor';
  attachDirectoryToPolicy: boolean;
  managedConnectionId: string | null;
  policySsoEditId: string | null;
}

type AccessEvent =
  | { type: 'EDIT' }
  | { type: 'BACK' }
  | { type: 'SAVED' }
  | { type: 'OPEN_SSO_SETUP'; attach: boolean }
  | { type: 'CLOSE_SSO_SETUP' }
  | { type: 'OPEN_DIRECTORY_SETUP'; from: 'list' | 'editor' }
  | { type: 'CLOSE_DIRECTORY_SETUP' }
  | { type: 'MANAGE_SSO'; id: string }
  | { type: 'MANAGE_DIRECTORY'; id: string }
  | { type: 'CLOSE_MANAGE' }
  | { type: 'EDIT_POLICY_SSO'; id: string }
  | { type: 'CLOSE_POLICY_SSO_EDIT' };

const { createMachine, assign } = setup<AccessContext, AccessEvent>();

const initialContext: AccessContext = {
  ssoSetupOpen: false,
  attachSsoToPolicy: false,
  returnScreen: 'list',
  attachDirectoryToPolicy: false,
  managedConnectionId: null,
  policySsoEditId: null,
};

export const accessMachine = createMachine({
  initial: 'list',
  context: initialContext,
  states: {
    list: {
      on: {
        EDIT: 'editor',
        OPEN_SSO_SETUP: {
          actions: assign((_, event) => ({
            ssoSetupOpen: true,
            attachSsoToPolicy: event.attach,
          })),
        },
        CLOSE_SSO_SETUP: {
          actions: assign(() => ({
            ssoSetupOpen: false,
            attachSsoToPolicy: false,
          })),
        },
        OPEN_DIRECTORY_SETUP: {
          target: 'directorySetup',
          actions: assign((_, event) => ({
            returnScreen: event.from,
            attachDirectoryToPolicy: event.from === 'editor',
          })),
        },
        MANAGE_SSO: {
          target: 'manageSso',
          actions: assign((_, event) => ({ managedConnectionId: event.id })),
        },
        MANAGE_DIRECTORY: {
          target: 'manageDirectory',
          actions: assign((_, event) => ({
            returnScreen: 'list' as const,
            managedConnectionId: event.id,
          })),
        },
      },
    },
    editor: {
      on: {
        BACK: {
          target: 'list',
          actions: assign(() => ({
            ssoSetupOpen: false,
            attachSsoToPolicy: false,
            policySsoEditId: null,
          })),
        },
        SAVED: {
          target: 'list',
          actions: assign(() => ({
            ssoSetupOpen: false,
            attachSsoToPolicy: false,
            policySsoEditId: null,
          })),
        },
        OPEN_SSO_SETUP: {
          actions: assign((_, event) => ({
            ssoSetupOpen: true,
            attachSsoToPolicy: event.attach,
          })),
        },
        CLOSE_SSO_SETUP: {
          actions: assign(() => ({
            ssoSetupOpen: false,
            attachSsoToPolicy: false,
          })),
        },
        OPEN_DIRECTORY_SETUP: {
          target: 'directorySetup',
          actions: assign(() => ({
            returnScreen: 'editor' as const,
            attachDirectoryToPolicy: true,
          })),
        },
        EDIT_POLICY_SSO: {
          actions: assign((_, event) => ({ policySsoEditId: event.id })),
        },
        CLOSE_POLICY_SSO_EDIT: {
          actions: assign(() => ({ policySsoEditId: null })),
        },
        MANAGE_DIRECTORY: {
          target: 'manageDirectory',
          actions: assign((_, event) => ({
            returnScreen: 'editor' as const,
            managedConnectionId: event.id,
          })),
        },
      },
    },
    directorySetup: {
      on: {
        CLOSE_DIRECTORY_SETUP: [
          {
            guard: context => context.returnScreen === 'editor',
            target: 'editor',
            actions: assign(() => ({ attachDirectoryToPolicy: false })),
          },
          {
            target: 'list',
            actions: assign(() => ({ attachDirectoryToPolicy: false })),
          },
        ],
      },
    },
    manageSso: {
      on: {
        CLOSE_MANAGE: {
          target: 'list',
          actions: assign(() => ({ managedConnectionId: null })),
        },
      },
    },
    manageDirectory: {
      on: {
        CLOSE_MANAGE: [
          {
            guard: context => context.returnScreen === 'editor',
            target: 'editor',
            actions: assign(() => ({ managedConnectionId: null })),
          },
          {
            target: 'list',
            actions: assign(() => ({ managedConnectionId: null })),
          },
        ],
      },
    },
  },
});

const subPageMap: Record<string, AccessSubPage> = {
  editor: 'editor',
  directorySetup: 'directory',
  manageSso: 'manageSso',
  manageDirectory: 'manageDirectory',
};

function resolveBackLabel({
  subPage,
  returnScreen,
  hasPolicyId,
  messages,
}: {
  subPage: AccessSubPage;
  returnScreen: 'list' | 'editor';
  hasPolicyId: boolean;
  messages: { title: string; managePolicy: string; addPolicy: string; connections: string };
}) {
  if (subPage === 'editor') {
    return messages.title;
  }
  if (subPage === 'directory' || subPage === 'manageDirectory') {
    if (returnScreen === 'editor') {
      return hasPolicyId ? messages.managePolicy : messages.addPolicy;
    }
    return messages.connections;
  }
  if (subPage === 'manageSso') {
    return messages.connections;
  }
  return undefined;
}

export function useAccessController(data: AccessData) {
  const m = useMessages('organizationProfile').access;
  const [state, send] = useMachine(accessMachine);
  const [tab, setTab] = useState('policies');
  const policyLoad = usePendingAction({ errorFallback: m.loadPolicyError });

  const policy = useAccessPolicyController({
    data,
    onSaved: () => {
      send({ type: 'SAVED' });
    },
  });

  const subPage: AccessSubPage = subPageMap[state.value] ?? null;
  const isManagingConnection = state.value === 'manageSso' || state.value === 'manageDirectory';

  const managedConnection =
    isManagingConnection && state.context.managedConnectionId
      ? (data.connections.find(item => item.id === state.context.managedConnectionId) ?? null)
      : null;

  const policySsoEditConnection =
    state.value === 'editor' && state.context.policySsoEditId
      ? (data.connections.find(item => item.id === state.context.policySsoEditId && item.kind === 'sso') ?? null)
      : null;

  const exitEditor = () => {
    if (!policy.form.isSubmitting) {
      send({ type: 'BACK' });
    }
  };

  const closeDirectorySetup = (attachedConnection?: AccessConnection) => {
    if (attachedConnection && state.context.attachDirectoryToPolicy) {
      policy.attachCompletedConnection(attachedConnection);
    }
    data.onManageDirectory?.(null);
    send({ type: 'CLOSE_DIRECTORY_SETUP' });
  };

  const closeManage = () => {
    data.onManageDirectory?.(null);
    send({ type: 'CLOSE_MANAGE' });
  };

  const onEdit = (target?: AccessPolicy) => {
    const load = data.loadPolicy;
    if (target && load) {
      void policyLoad.run(target.id, async () => {
        const loaded = await load(target.id);
        policy.reset(loaded);
        send({ type: 'EDIT' });
      });
      return;
    }
    policyLoad.reset();
    policy.reset(target ?? { ...newPolicy(), authentication: data.newPolicyAuthentication ?? 'default' });
    send({ type: 'EDIT' });
  };

  const onSetup = (kind: ConnectionKind) => {
    const allowed = kind === 'sso' ? data.canCreateSso : data.canCreateDirectory;
    if (allowed === false) {
      return;
    }
    if (kind === 'sso') {
      send({ type: 'OPEN_SSO_SETUP', attach: state.value === 'editor' });
      return;
    }
    data.onManageDirectory?.(null);
    send({ type: 'OPEN_DIRECTORY_SETUP', from: state.value === 'editor' ? 'editor' : 'list' });
  };

  const onManage = (id: string) => {
    const connection = data.connections.find(item => item.id === id);
    if (!connection || connection.canManage === false) {
      return;
    }
    if (state.value === 'editor' && connection.kind === 'sso') {
      send({ type: 'EDIT_POLICY_SSO', id });
      return;
    }
    data.onManageDirectory?.(connection.kind === 'directory' ? connection.configuration.ssoConnectionId : null);
    send({ type: connection.kind === 'sso' ? 'MANAGE_SSO' : 'MANAGE_DIRECTORY', id });
  };

  const backLabel = resolveBackLabel({
    subPage,
    returnScreen: state.context.returnScreen,
    hasPolicyId: Boolean(policy.form.values.id),
    messages: m,
  });

  const backActions: Record<Exclude<AccessSubPage, null>, () => void> = {
    editor: exitEditor,
    directory: closeDirectorySetup,
    manageSso: closeManage,
    manageDirectory: closeManage,
  };

  const onBack = () => {
    if (subPage) {
      backActions[subPage]();
    }
  };

  const onSubPageChange = (next: string | null) => {
    if (next === null) {
      onBack();
    } else if (next === 'editor' && state.context.returnScreen === 'editor') {
      if (subPage === 'directory') {
        closeDirectorySetup();
      } else if (subPage === 'manageDirectory') {
        closeManage();
      }
    }
  };

  return {
    data,
    policy,
    tab,
    onTabChange: setTab,
    subPage,
    onSubPageChange,
    backLabel,
    onBack,
    backDisabled: subPage === 'editor' && policy.form.isSubmitting,
    policyLoad,
    onEdit,
    onSetup,
    onManage,
    ssoSetupOpen: state.context.ssoSetupOpen,
    onCompleteSsoSetup: (connection: AccessConnection) => {
      if (state.context.attachSsoToPolicy) {
        policy.attachCompletedConnection(connection);
      }
      send({ type: 'CLOSE_SSO_SETUP' });
    },
    onCloseSsoSetup: () => send({ type: 'CLOSE_SSO_SETUP' }),
    onCompleteDirectorySetup: (connection: AccessConnection) => closeDirectorySetup(connection),
    onCloseDirectorySetup: () => closeDirectorySetup(),
    managedConnection,
    onCloseManage: closeManage,
    policySsoEditConnection,
    onClosePolicySsoEdit: () => send({ type: 'CLOSE_POLICY_SSO_EDIT' }),
  };
}

export type AccessController = ReturnType<typeof useAccessController>;
