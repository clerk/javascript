import { DEBOUNCE_MS } from '@clerk/shared/internal/clerk-js/constants';
import { useEffect } from 'react';

import type { FieldFeedback } from '../../components/form';
import { useForm } from '../../components/form';
import { useDebouncedAsync } from '../../hooks/use-debounced-async';
import { usePendingAction } from '../../hooks/use-pending-action';
import { useMessages } from '../../localization';
import { setup } from '../../machine/setup';
import { useMachine } from '../../machine/use-machine';
import type { TaskResetPasswordModel, TaskResetPasswordValues } from './task-reset-password.types';
import type { TaskResetPasswordViewProps } from './task-reset-password.view';

export type TaskResetPasswordReadyModel = Extract<TaskResetPasswordModel, { status: 'ready' }>;

interface TaskResetPasswordHoldContext {
  /**
   * The model the reset started from. `setActive` leaves Clerk without a session until its
   * navigation ends, so the live model reports `loading` while the reset is still in flight.
   */
  frozenModel: TaskResetPasswordReadyModel | null;
  /** Resolves to the reset the form already started, so the form stays the owner of its pending state and errors. */
  reset: () => Promise<unknown>;
}

interface TaskResetPasswordHoldEvent {
  type: 'RESET';
  frozenModel: TaskResetPasswordReadyModel;
  reset: () => Promise<unknown>;
}

const { createMachine, assign, fromPromise } = setup<TaskResetPasswordHoldContext, TaskResetPasswordHoldEvent>();

const startReset = {
  RESET: {
    target: 'resetting' as const,
    actions: assign<TaskResetPasswordHoldEvent>((_, event) => ({
      frozenModel: event.frozenModel,
      reset: event.reset,
    })),
  },
};

const taskResetPasswordHoldMachine = createMachine({
  id: 'taskResetPasswordHold',
  initial: 'idle',
  context: {
    frozenModel: null,
    reset: () => Promise.resolve(),
  },
  states: {
    idle: { on: startReset },
    resetting: {
      invoke: fromPromise(context => context.reset(), {
        onDone: { target: 'succeeded' },
        onError: { target: 'idle', actions: assign(() => ({ frozenModel: null })) },
      }),
    },
    succeeded: { on: startReset },
  },
});

/**
 * Holds the card still across a reset. It answers with the model the reset started from while the
 * reset runs, and after it succeeds for as long as the live model is still `loading`, which is
 * until the page unloads when the reset ends in a full-page navigation. A failed reset drops that
 * model, so a later wait shows the caller's `fallback` again.
 *
 * `reverification` stays live, because the reset is what opens and closes it.
 */
export function useTaskResetPasswordHold(liveModel: TaskResetPasswordModel): TaskResetPasswordModel {
  const [snapshot, send] = useMachine(taskResetPasswordHoldMachine);
  const isHolding =
    snapshot.value === 'resetting' || (snapshot.value === 'succeeded' && liveModel.status === 'loading');
  const model = (isHolding ? snapshot.context.frozenModel : null) ?? liveModel;

  if (model.status !== 'ready') {
    return model;
  }

  return {
    ...model,
    reverification: liveModel.status === 'ready' ? liveModel.reverification : model.reverification,
    resetPassword: value => {
      const reset = model.resetPassword(value);
      send({ type: 'RESET', frozenModel: model, reset: () => reset });
      return reset;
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

export function useTaskResetPasswordController(model: TaskResetPasswordReadyModel): TaskResetPasswordViewProps {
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

  const password = form.values.newPassword;
  const strength = useDebouncedAsync(password, value => model.validatePassword(value), {
    delayMs: DEBOUNCE_MS,
    enabled: password !== '' || form.fields.newPassword.touched,
  });
  const passwordFeedback: FieldFeedback | undefined = strength.isError
    ? { type: 'error', message: genericError }
    : strength.data;

  return {
    step: (form.isSubmitting && model.reverification.visible) || snapshot.context.verified ? 'verify' : 'reset',
    renderBranding: model.renderBranding,
    applicationLogo: model.applicationLogo,
    identifier: model.identifier,
    form,
    isPending,
    onSubmit: succeeded ? event => event.preventDefault() : form.handleSubmit,
    passwordFeedback,
    reverification: model.reverification,
    signOut: {
      onSignOut: () => void signOut.run('signOut', model.onSignOut),
      isDisabled: isPending || signOut.isPending,
      errorMessage: signOut.error,
    },
  };
}
