import type { Ref } from 'react';
import { useContext, useRef } from 'react';

import type { ConfirmController } from '../../../blocks/confirm';
import { useConfirmController } from '../../../blocks/confirm';
import type { DialogFocusTarget } from '../../../components/dialog';
import { PanelContext } from '../../../components/panel/panel';
import { useListRemovalFocus } from '../../../hooks/use-list-removal-focus';
import { usePendingAction } from '../../../hooks/use-pending-action';
import { useMessages } from '../../../localization';
import { REDIRECT_HOLD_MS } from '../../../utils/redirect';
import type { ReverificationController } from '../../reverification';
import type {
  ConnectedAccountActionResult,
  UserProfileConnectedAccount,
  UserProfileConnectionProvider,
} from './user-profile-connected-accounts-section.types';

export interface UserProfileConnectedAccountsControllerOptions {
  accounts: UserProfileConnectedAccount[];
  availableProviders: UserProfileConnectionProvider[];
  onConnect: (id: string) => Promise<ConnectedAccountActionResult>;
  onReconnect: (id: string) => Promise<ConnectedAccountActionResult>;
  onRemove?: (id: string) => void | Promise<void>;
  removeReverification: ReverificationController;
  reconnectReverification: ReverificationController;
  connectReverification: ReverificationController;
}

export interface UserProfileConnectedAccountsController {
  accounts: UserProfileConnectedAccount[];
  availableProviders: UserProfileConnectionProvider[];
  isDisabled: boolean;
  onConnect: (id: string) => void;
  onReconnect: (id: string) => void;
  sectionRef: Ref<HTMLDivElement>;
  registerTrigger: (id: string) => Ref<HTMLButtonElement>;
  remove: ConfirmController<UserProfileConnectedAccount> | undefined;
  finalFocus: DialogFocusTarget;
  reconnectReverification: ReverificationController;
  reconnectFinalFocus: DialogFocusTarget;
  connectReverification: ReverificationController;
  connectFinalFocus: DialogFocusTarget;
}

export function useUserProfileConnectedAccountsController({
  accounts,
  availableProviders,
  onConnect,
  onReconnect,
  onRemove,
  removeReverification,
  reconnectReverification,
  connectReverification,
}: UserProfileConnectedAccountsControllerOptions): UserProfileConnectedAccountsController {
  const messages = useMessages('userProfile').connectedAccounts;
  const actions = usePendingAction({ errorFallback: messages.errors.generic });
  const sectionRef = useRef<HTMLDivElement>(null);
  const panel = useContext(PanelContext);
  const removalFocus = useListRemovalFocus({
    ids: accounts.map(account => account.id),
    onRemove,
    fallback: () =>
      sectionRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])') ??
      sectionRef.current ??
      panel?.titleRef.current ??
      null,
  });
  const remove = useConfirmController<UserProfileConnectedAccount>({
    onConfirm: account => removalFocus.remove(account.id),
    reverification: removeReverification,
  });

  const run = (id: string, action: (id: string) => Promise<ConnectedAccountActionResult>) =>
    void actions.run(id, async () => {
      if ((await action(id)) === 'redirecting') {
        await new Promise(resolve => setTimeout(resolve, REDIRECT_HOLD_MS));
      }
    });

  return {
    accounts: accounts.map(account =>
      actions.errorKey === account.id ? { ...account, reconnectError: actions.error } : account,
    ),
    availableProviders: availableProviders.map(provider => ({
      ...provider,
      isPending: actions.pendingKey === provider.id,
      connectError: actions.errorKey === provider.id ? actions.error : undefined,
    })),
    isDisabled: actions.isPending || remove.isPending,
    onConnect: id => run(id, onConnect),
    onReconnect: id => run(id, onReconnect),
    sectionRef,
    registerTrigger: removalFocus.registerTrigger,
    remove: onRemove ? remove : undefined,
    finalFocus: removalFocus.finalFocus,
    reconnectReverification,
    reconnectFinalFocus: () => (actions.lastKey ? removalFocus.trigger(actions.lastKey) : null),
    connectReverification,
    connectFinalFocus: () => (actions.lastKey ? removalFocus.trigger(actions.lastKey) : null),
  };
}
