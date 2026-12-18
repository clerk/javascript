import { DEBOUNCE_MS } from '@clerk/shared/internal/clerk-js/constants';
import { useEffect } from 'react';

import type { FieldFeedback } from '../../components/form';
import { useForm } from '../../components/form';
import { useDebouncedAsync } from '../../hooks/use-debounced-async';
import { usePendingAction } from '../../hooks/use-pending-action';
import { useMessages } from '../../localization';
import { setup } from '../../machine/setup';
import { useMachine } from '../../machine/use-machine';
import type { HostUrl } from '../../routing/window-location';
import { useWindowUrl } from '../../routing/window-location';
import { CLOSED_REVERIFICATION, waitsOnUser } from '../reverification';
import type { TaskResetPasswordModel, TaskResetPasswordValues } from './task-reset-password.types';
import type { TaskResetPasswordViewProps } from './task-reset-password.view';

export type TaskResetPasswordReadyModel = Extract<TaskResetPasswordModel, { status: 'ready' }>;

interface TaskResetPasswordHoldContext {
  /**
   * The model the action started from. `setActive` and `signOut` leave Clerk without a session until
   * their navigation ends, so the live model reports `loading` or `unavailable` while the action is still in flight.
   */
  frozenModel: TaskResetPasswordReadyModel | null;
  /** Resolves to the action the card already started, so the card stays the owner of its pending state and errors. */
  action: () => Promise<unknown>;
  /**
   * The page the action started on. A sign-out holds the card until the page is another, unless it resolves to `stay`,
   * having landed on the page it started on.
   */
  startedOn: HostUrl | undefined;
  /** The session the action runs on. */
  sessionId: string | undefined;
}

type TaskResetPasswordHoldEvent =
  | {
      type: 'RESET' | 'SIGN_OUT';
      frozenModel: TaskResetPasswordReadyModel;
      action: () => Promise<unknown>;
      startedOn: HostUrl | undefined;
    }
  | { type: 'PAGE_CHANGED' };

type TaskResetPasswordStartEvent = Exclude<TaskResetPasswordHoldEvent, { type: 'PAGE_CHANGED' }>;

const { createMachine, assign, fromPromise } = setup<TaskResetPasswordHoldContext, TaskResetPasswordHoldEvent>();

const startAction = assign<TaskResetPasswordStartEvent>((_, event) => ({
  frozenModel: event.frozenModel,
  action: event.action,
  startedOn: event.startedOn,
  sessionId: event.frozenModel.sessionId,
}));
const startActions = {
  RESET: { target: 'resetting' as const, actions: startAction },
  SIGN_OUT: { target: 'signingOut' as const, actions: startAction },
};
const thaw = assign(() => ({ frozenModel: null }));
const release = { target: 'idle' as const, actions: thaw };

const taskResetPasswordHoldMachine = createMachine({
  id: 'taskResetPasswordHold',
  initial: 'idle',
  context: {
    frozenModel: null,
    action: () => Promise.resolve(),
    startedOn: undefined,
    sessionId: undefined,
  },
  states: {
    idle: { on: startActions },
    // A sign-out from a reverification prompt takes the card over from the reset waiting on it.
    resetting: {
      on: { SIGN_OUT: startActions.SIGN_OUT },
      invoke: fromPromise(context => context.action(), {
        onDone: { target: 'succeeded' },
        onError: { target: 'failed', actions: thaw },
      }),
    },
    succeeded: { on: startActions },
    // The password can change and the session then fail to continue, which leaves the session without its task. A flow
    // that hosts the task has no other card to show, so this one stays, usable, for a retry that only activates.
    failed: { on: startActions },
    signingOut: {
      invoke: fromPromise(context => context.action(), {
        onDone: [{ target: 'signedOut', guard: (_, event) => event.output !== 'stay' }, release],
        onError: release,
      }),
    },
    // A host router can settle the sign-out's navigation before the next page renders, so the card stays as the
    // click left it until the page is another. A host that keeps the card mounted gets it back, usable.
    signedOut: { on: { PAGE_CHANGED: release } },
  },
});

function isTaskGone(model: TaskResetPasswordModel, sessionId: string | undefined): boolean {
  return model.status === 'ready' && model.sessionId === sessionId && !model.isOnTask;
}

export interface TaskResetPasswordHold {
  model: TaskResetPasswordModel;
  /** A reset or sign-out runs, or has dropped the session or the task the card was drawn from, so the card stays. */
  isHolding: boolean;
  /** A sign-out runs, or has run and the page has not changed yet. */
  isSigningOut: boolean;
}

/**
 * Holds the card still across a reset or a sign-out. It answers with the model the action started from while the
 * action runs. After a reset succeeds it holds for as long as the live model is still `loading`, which is until the
 * page unloads when the reset ends in a full-page navigation, and after a sign-out succeeds it holds until the page
 * changes, or settles on the page it started on. A failed action drops that model, so a later wait shows the caller's
 * `fallback` again. A reset that changed the password and then failed to activate still holds, on the live model.
 *
 * `reverification` stays live, because the reset is what opens and closes it, until a sign-out closes it.
 */
export function useTaskResetPasswordHold(liveModel: TaskResetPasswordModel): TaskResetPasswordHold {
  const [snapshot, send] = useMachine(taskResetPasswordHoldMachine);
  const page = useWindowUrl(true);
  // As the modal host closes a modal: the page is derived at render, and the machine hears it from an effect.
  const leftPage = snapshot.value === 'signedOut' && snapshot.context.startedOn !== page;
  useEffect(() => {
    if (leftPage) {
      send({ type: 'PAGE_CHANGED' });
    }
  }, [leftPage, send]);
  const isSigningOut = snapshot.value === 'signingOut' || (snapshot.value === 'signedOut' && !leftPage);
  const isHolding =
    snapshot.value === 'resetting' ||
    isSigningOut ||
    (snapshot.value === 'succeeded' && liveModel.status === 'loading') ||
    (snapshot.value === 'failed' && isTaskGone(liveModel, snapshot.context.sessionId));
  const model = (isHolding ? snapshot.context.frozenModel : null) ?? liveModel;

  if (model.status !== 'ready') {
    return { model, isHolding, isSigningOut };
  }

  const start = (type: TaskResetPasswordStartEvent['type'], action: Promise<unknown>) =>
    send({ type, frozenModel: model, action: () => action, startedOn: page });

  const liveReverification = liveModel.status === 'ready' ? liveModel.reverification : model.reverification;

  return {
    isHolding,
    isSigningOut,
    model: {
      ...model,
      reverification: isSigningOut ? CLOSED_REVERIFICATION : liveReverification,
      resetPassword: value => {
        const reset = model.resetPassword(value);
        start('RESET', reset);
        return reset;
      },
      onSignOut: () => {
        const signOut = model.onSignOut();
        start('SIGN_OUT', signOut);
        return signOut;
      },
    },
  };
}

interface TaskResetPasswordSubmitContext {
  reset: () => Promise<unknown>;
  verified: boolean;
}

type TaskResetPasswordSubmitEvent = { type: 'SUBMIT'; reset: () => Promise<unknown> } | { type: 'VERIFIED' };

const submit = setup<TaskResetPasswordSubmitContext, TaskResetPasswordSubmitEvent>();

const taskResetPasswordSubmitMachine = submit.createMachine({
  id: 'taskResetPasswordSubmit',
  initial: 'editing',
  context: {
    reset: () => Promise.resolve(),
    verified: false,
  },
  states: {
    editing: {
      on: {
        SUBMIT: {
          target: 'resetting',
          actions: submit.assign((_, event) => ({ reset: event.reset })),
        },
      },
    },
    resetting: {
      invoke: submit.fromPromise(context => context.reset(), {
        onDone: { target: 'succeeded' },
        onError: { target: 'editing', actions: submit.assign(() => ({ verified: false })) },
      }),
      on: {
        VERIFIED: { actions: submit.assign(() => ({ verified: true })) },
      },
    },
    succeeded: {},
  },
});

const initialValues: TaskResetPasswordValues = {
  newPassword: '',
  confirmPassword: '',
  signOutOfOtherSessions: true,
};

export interface TaskResetPasswordControllerOptions {
  /** The hold's sign-out, which outlasts the click's own run until the page changes (`isSigningOut`). */
  isSigningOut?: boolean;
}

export function useTaskResetPasswordController(
  model: TaskResetPasswordReadyModel,
  { isSigningOut = false }: TaskResetPasswordControllerOptions = {},
): TaskResetPasswordViewProps {
  const m = useMessages('taskResetPassword');
  const genericError = useMessages('errors').generic;
  const signOut = usePendingAction<'signOut'>();
  const [snapshot, send] = useMachine(taskResetPasswordSubmitMachine);
  const form = useForm({
    initialValues,
    fields: {
      confirmPassword: {
        validate: (value, values) => {
          if (value !== values.newPassword) {
            return { type: 'error', message: m.errors.mismatch };
          }
          return value ? { type: 'success', message: m.passwordsMatch } : undefined;
        },
      },
    },
    canSubmit: values => values.newPassword !== '',
    onSubmit: values => {
      const reset = model.resetPassword({
        newPassword: values.newPassword,
        signOutOfOtherSessions: values.signOutOfOtherSessions,
      });
      send({ type: 'SUBMIT', reset: () => reset });
      return reset;
    },
  });

  const needsVerified =
    snapshot.value === 'resetting' && !snapshot.context.verified && model.reverification.status === 'retrying';
  /* eslint-disable react-you-might-not-need-an-effect/no-event-handler -- Syncs the machine with the reverification status, which changes outside this component. */
  useEffect(() => {
    if (needsVerified) {
      send({ type: 'VERIFIED' });
    }
  }, [needsVerified, send]);
  /* eslint-enable react-you-might-not-need-an-effect/no-event-handler */

  const succeeded = snapshot.value === 'succeeded';
  const isPending = form.isSubmitting || succeeded;
  const isSignOutPending = signOut.isPending || isSigningOut;
  const reverifying = form.isSubmitting && model.reverification.visible;

  const password = form.values.newPassword;
  const strength = useDebouncedAsync(password, value => model.validatePassword(value), {
    delayMs: DEBOUNCE_MS,
    // Clicking Sign out blurs an empty field, which is no reason to ask for a password.
    enabled: password !== '' || (form.fields.newPassword.touched && !isSignOutPending),
  });
  const passwordFeedback: FieldFeedback | undefined = strength.isError
    ? { type: 'error', message: genericError }
    : strength.data;

  return {
    step: reverifying || snapshot.context.verified ? 'verify' : 'reset',
    renderBranding: model.renderBranding,
    applicationLogo: model.applicationLogo,
    identifier: model.identifier,
    form,
    // Signing out from the reverification prompt abandons the reset that waits on it.
    isPending: isPending && !isSignOutPending,
    isDisabled: isSignOutPending,
    onSubmit: succeeded || isSignOutPending ? event => event.preventDefault() : form.handleSubmit,
    passwordFeedback,
    reverification: model.reverification,
    signOut: {
      onSignOut: () => void signOut.run('signOut', model.onSignOut),
      // While the reverification prompt waits on the user rather than on Clerk, the user can still leave it, as closing
      // `ui`'s prompt allows. Once verified, the reset runs again and would change the password after a sign-out.
      isDisabled: isSignOutPending || (isPending && !waitsOnUser(model.reverification)),
      errorMessage: signOut.error,
    },
  };
}
