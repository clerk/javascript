import { useEffect, useId, useState } from 'react';

import type { ErrorDescription } from '../../localization';
import { fill, useErrorText } from '../../localization';
import { setup } from '../../machine/setup';
import { useMachine } from '../../machine/use-machine';
import { toLocalizableError } from '../../utils/errors';
import type {
  OAuthConsentAccountSwitch,
  OAuthConsentMessages,
  OAuthConsentModel,
  OAuthConsentReadyModel,
  OAuthConsentViewProps,
} from './oauth-consent.types';
import { OFFLINE_ACCESS_SCOPE, PRIVATE_METADATA_SCOPE, USER_ORG_READ_SCOPE } from './oauth-consent.utils';

interface AccountSwitchContext {
  frozenModel: OAuthConsentReadyModel | null;
  run: () => Promise<unknown>;
  error: ErrorDescription | null;
}

type AccountSwitchEvent =
  | { type: 'SWITCH'; frozenModel: OAuthConsentReadyModel; run: () => Promise<unknown> }
  | { type: 'ARRIVE' };

const { createMachine, assign, fromPromise } = setup<AccountSwitchContext, AccountSwitchEvent>();

const accountSwitchMachine = createMachine({
  id: 'oauthConsentAccountSwitch',
  initial: 'idle',
  context: { frozenModel: null, run: () => Promise.resolve(), error: null },
  states: {
    idle: {
      on: {
        SWITCH: {
          target: 'switching',
          actions: assign((_, event) => ({ frozenModel: event.frozenModel, run: event.run, error: null })),
        },
      },
    },
    switching: {
      invoke: fromPromise(context => context.run(), {
        onDone: { target: 'arriving' },
        onError: {
          target: 'idle',
          actions: assign((_, event) => ({ frozenModel: null, error: toLocalizableError(event.error) })),
        },
      }),
    },
    arriving: {
      on: { ARRIVE: { target: 'idle', actions: assign(() => ({ frozenModel: null })) } },
    },
  },
});

function hasArrived(model: OAuthConsentModel, frozenModel: OAuthConsentReadyModel | null): boolean {
  if (model.status === 'loading' || model.status === 'fetching') {
    return false;
  }
  return model.status !== 'ready' || model.actionUrl !== frozenModel?.actionUrl;
}

export function useOAuthConsentAccountSwitchController(
  liveModel: OAuthConsentModel,
  messages: OAuthConsentMessages,
): { model: OAuthConsentModel; accountSwitch: OAuthConsentAccountSwitch } {
  const [{ value, context }, send] = useMachine(accountSwitchMachine);
  const errorText = useErrorText();
  const isArriving = value === 'arriving';
  const arrived = isArriving && hasArrived(liveModel, context.frozenModel);
  const isSwitching = value === 'switching' || (isArriving && !arrived);
  const model = isSwitching ? (context.frozenModel ?? liveModel) : liveModel;
  const readyModel = model.status === 'ready' ? model : undefined;
  const switchAccount = readyModel?.onSwitchAccount;

  useEffect(() => {
    if (arrived) {
      send({ type: 'ARRIVE' });
    }
  }, [arrived, send]);

  return {
    model,
    accountSwitch: {
      isSwitching,
      errorMessage: context.error ? errorText(context.error, messages.accountSwitcher.switchError) : undefined,
      onSwitchAccount:
        readyModel && switchAccount
          ? sessionId => send({ type: 'SWITCH', frozenModel: readyModel, run: () => switchAccount(sessionId) })
          : undefined,
    },
  };
}

export function useOAuthConsentController(
  {
    status: _status,
    scopes,
    organizations,
    defaultOrganizationId,
    maxOrganizations,
    onSwitchAccount: _onSwitchAccount,
    ...model
  }: OAuthConsentReadyModel,
  messages: OAuthConsentMessages,
  accountSwitch: OAuthConsentAccountSwitch,
): OAuthConsentViewProps {
  const [uncheckedScopes, setUncheckedScopes] = useState<readonly string[]>([]);
  const [selectedOrganizationIds, setSelectedOrganizationIds] = useState<string[] | null>(null);
  const [isRedirectUrlOpen, setIsRedirectUrlOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<'allow' | 'deny'>();
  const formId = useId();

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setPendingAction(undefined);
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const checked = scopes
    .map(item => item.scope)
    .filter(scope => scope === OFFLINE_ACCESS_SCOPE || !uncheckedScopes.includes(scope));
  const sharesOrganizations = checked.includes(USER_ORG_READ_SCOPE);
  const pickedOrganizationIds =
    selectedOrganizationIds ?? (defaultOrganizationId === null ? [] : [defaultOrganizationId]);
  const organizationIds = sharesOrganizations
    ? organizations
        .map(organization => organization.value)
        .filter(id => pickedOrganizationIds.includes(id))
        .sort((a, b) => Number(b === defaultOrganizationId) - Number(a === defaultOrganizationId))
    : [];

  return {
    ...model,
    messages,
    formId,
    scopes: scopes.map(({ scope, description }) => ({
      scope,
      label:
        scope === PRIVATE_METADATA_SCOPE
          ? fill(messages.privateMetadata, { applicationName: model.applicationName })
          : description || scope,
      required: scope === OFFLINE_ACCESS_SCOPE,
    })),
    scopeSelection: {
      checked,
      onCheckedChange: (scope, isChecked) =>
        setUncheckedScopes(current => (isChecked ? current.filter(item => item !== scope) : [...current, scope])),
    },
    scope: checked.join(' ') || OFFLINE_ACCESS_SCOPE,
    organizations: sharesOrganizations ? organizations : [],
    organizationSelection:
      maxOrganizations > 1
        ? {
            multiple: true,
            organizationIds,
            onOrganizationIdsChange: setSelectedOrganizationIds,
            limit: maxOrganizations,
          }
        : {
            organizationId: sharesOrganizations ? (organizationIds[0] ?? defaultOrganizationId) : null,
            onOrganizationIdChange: organizationId => setSelectedOrganizationIds([organizationId]),
          },
    isRedirectUrlOpen,
    onRedirectUrlOpenChange: setIsRedirectUrlOpen,
    isSwitchingAccount: accountSwitch.isSwitching,
    switchAccountError: accountSwitch.errorMessage,
    onSwitchAccount: accountSwitch.onSwitchAccount,
    pendingAction,
    onAllow: () => setPendingAction('allow'),
    onDeny: () => setPendingAction('deny'),
  };
}
