import { useEffect, useMemo, useState } from 'react';

import { useSpinDelay } from '../../hooks/use-spin-delay';
import type { ErrorDescription } from '../../localization';
import { useErrorText, useMessages } from '../../localization';
import { setup } from '../../machine/setup';
import { useMachine } from '../../machine/use-machine';
import type { HostUrl } from '../../routing/window-location';
import { useWindowUrl } from '../../routing/window-location';
import { toLocalizableError } from '../../utils/errors';
import type { OrganizationListModel } from './organization-list.model';
import { organizationListBusyKeys } from './organization-list.types';

export type OrganizationListReadyModel = Extract<OrganizationListModel, { status: 'ready' }>;

interface OrganizationListMachineContext<M> {
  pendingKey: string | null;
  frozenModel: M | null;
  run: () => Promise<unknown>;
  leaves: boolean;
  showsError: boolean;
  /**
   * The page the action started on. An action that leaves holds the screen until the page is another, unless it resolves
   * to `stay`, having landed on the page it started on.
   */
  startedOn: HostUrl | undefined;
  error: ErrorDescription | undefined;
}

type OrganizationListMachineEvent<M> =
  | {
      type: 'RUN';
      key: string;
      frozenModel: M;
      run: () => Promise<unknown>;
      leaves: boolean;
      showsError: boolean;
      startedOn: HostUrl | undefined;
    }
  | { type: 'PAGE_CHANGED' }
  | { type: 'DISMISS' };

function createOrganizationListMachine<M>() {
  const { createMachine, assign, fromPromise } = setup<
    OrganizationListMachineContext<M>,
    OrganizationListMachineEvent<M>
  >();
  const settled = { pendingKey: null, frozenModel: null };

  return createMachine({
    id: 'organizationList',
    initial: 'idle',
    context: {
      pendingKey: null,
      frozenModel: null,
      run: () => Promise.resolve(),
      leaves: false,
      showsError: true,
      startedOn: undefined,
      error: undefined,
    },
    states: {
      idle: {
        on: {
          RUN: {
            target: 'busy',
            actions: assign((_, event) => ({
              pendingKey: event.key,
              frozenModel: event.frozenModel,
              run: event.run,
              leaves: event.leaves,
              showsError: event.showsError,
              startedOn: event.startedOn,
              error: undefined,
            })),
          },
          DISMISS: { actions: assign(() => ({ error: undefined })) },
        },
      },
      busy: {
        invoke: fromPromise(context => context.run(), {
          onDone: [
            { target: 'left', guard: (context, event) => context.leaves && event.output !== 'stay' },
            { target: 'idle', actions: assign(() => settled) },
          ],
          onError: {
            target: 'idle',
            actions: assign((context, event) => ({
              ...settled,
              error: context.showsError ? toLocalizableError(event.error) : undefined,
            })),
          },
        }),
      },
      // Signing out has emptied the session the live model reads, and a host router can settle its navigation before
      // the next page renders, so the card stays as the click left it until the page is another. A host that keeps the
      // card mounted across that navigation gets it back, usable.
      left: { on: { PAGE_CHANGED: { target: 'idle', actions: assign(() => settled) } } },
    },
  });
}

type OrganizationListActions = 'onSelectOrganization' | 'onAcceptInvitation' | 'onAcceptSuggestion' | 'onSignOut';

export type OrganizationListController<M extends OrganizationListReadyModel = OrganizationListReadyModel> =
  | { status: 'loading' }
  | { status: 'hidden' }
  | (Omit<M, 'status' | OrganizationListActions> & {
      status: 'ready';
      /** The key shown pending, spin-delayed so a quick action does not flash. */
      pendingKey: string | null;
      /** An action runs or holds the screen, straight from the machine. */
      isPending: boolean;
      error: string | undefined;
      onDismissError: () => void;
      onSelectOrganization: (organizationId: string | null) => void;
      onAcceptInvitation: (invitationId: string) => void;
      onAcceptSuggestion: (suggestionId: string) => void;
      onSignOut?: () => void;
    });

export type OrganizationListReadyController<M extends OrganizationListReadyModel = OrganizationListReadyModel> =
  Extract<OrganizationListController<M>, { status: 'ready' }>;

export interface OrganizationListControllerOptions {
  /**
   * Choosing or creating an organization leaves the page, as a session task's does, so it holds the list's screen until
   * the page changes.
   */
  activationLeaves?: boolean;
}

export function useOrganizationListController<M extends OrganizationListReadyModel = OrganizationListReadyModel>(
  model: M | Exclude<OrganizationListModel, { status: 'ready' }>,
  { activationLeaves = false }: OrganizationListControllerOptions = {},
): OrganizationListController<M> {
  const m = useMessages('organizationList');
  const errorText = useErrorText();
  const machine = useMemo(() => createOrganizationListMachine<M>(), []);
  const [snapshot, send] = useMachine(machine);
  const page = useWindowUrl(true);
  // As the modal host closes a modal: the page is derived at render, and the machine hears it from an effect.
  const leftPage = snapshot.value === 'left' && snapshot.context.startedOn !== page;
  useEffect(() => {
    if (leftPage) {
      send({ type: 'PAGE_CHANGED' });
    }
  }, [leftPage, send]);
  const context = leftPage ? { ...snapshot.context, pendingKey: null, frozenModel: null } : snapshot.context;
  const pendingKey = useSpinDelay(context.pendingKey, { delay: 0 });

  const resolvedModel = context.frozenModel ?? model;
  if (resolvedModel.status !== 'ready') {
    return { status: resolvedModel.status };
  }

  const start = (key: string, run: () => Promise<unknown>, leaves: boolean, showsError = true) =>
    send({ type: 'RUN', key, frozenModel: resolvedModel, run, leaves, showsError, startedOn: page });

  const runAction =
    <Args extends unknown[]>(
      keyFor: (...args: Args) => string,
      fn: (...args: Args) => Promise<unknown>,
      { leaves = false }: { leaves?: boolean } = {},
    ) =>
    (...args: Args) =>
      start(keyFor(...args), () => fn(...args), leaves);

  const {
    status: _status,
    onSelectOrganization,
    onAcceptInvitation,
    onAcceptSuggestion,
    onSignOut,
    createOrganization,
    ...data
  } = resolvedModel;

  return {
    status: 'ready',
    ...data,
    // The create form shows its own pending state and errors, so the list only holds its screen while it runs.
    createOrganization:
      createOrganization && activationLeaves
        ? {
            ...createOrganization,
            onCreate: values => {
              const created = createOrganization.onCreate(values);
              start(organizationListBusyKeys.createOrganization(), async () => (await created).landing, true, false);
              return created;
            },
          }
        : createOrganization,
    pendingKey,
    isPending: context.pendingKey !== null,
    error: context.error ? errorText(context.error, m.error) : undefined,
    onDismissError: () => send({ type: 'DISMISS' }),
    onSelectOrganization: runAction(organizationListBusyKeys.selectOrganization, onSelectOrganization, {
      leaves: activationLeaves,
    }),
    onAcceptInvitation: runAction(organizationListBusyKeys.acceptInvitation, onAcceptInvitation),
    onAcceptSuggestion: runAction(organizationListBusyKeys.acceptSuggestion, onAcceptSuggestion),
    onSignOut: onSignOut && runAction(organizationListBusyKeys.signOut, onSignOut, { leaves: true }),
  };
}

export interface OrganizationListScreenController {
  creating: boolean;
  onCreateOrganization?: () => void;
  onCancelCreate?: () => void;
  onCreated: () => void;
}

export function useOrganizationListScreenController(
  controller: Pick<
    OrganizationListReadyController,
    'memberships' | 'invitations' | 'suggestions' | 'hidePersonal' | 'createOrganization' | 'onDismissError'
  >,
): OrganizationListScreenController {
  const hasOrganizations =
    controller.memberships.length + controller.invitations.length + controller.suggestions.length > 0;
  const startsOnCreate = controller.hidePersonal && !hasOrganizations && Boolean(controller.createOrganization);
  const [creating, setCreating] = useState(startsOnCreate);

  return {
    creating: creating && Boolean(controller.createOrganization),
    onCreateOrganization: controller.createOrganization
      ? () => {
          controller.onDismissError();
          setCreating(true);
        }
      : undefined,
    onCancelCreate: startsOnCreate ? undefined : () => setCreating(false),
    onCreated: () => setCreating(false),
  };
}
