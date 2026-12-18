'use client';

import type { ReactElement } from 'react';
import { useEffect, useMemo, useState } from 'react';

import { CardContext } from '../../components/card';
import type { AuthTaskStatus } from '../auth-flow/auth-flow.types';
import type { TaskResetPasswordHold, TaskResetPasswordReadyModel } from './task-reset-password.controller';
import { useTaskResetPasswordController, useTaskResetPasswordHold } from './task-reset-password.controller';
import type { TaskResetPasswordModelOptions } from './task-reset-password.model';
import { useTaskResetPasswordModel } from './task-reset-password.model';
import type { TaskResetPasswordProps } from './task-reset-password.types';
import { TaskResetPasswordSteps, TaskResetPasswordView } from './task-reset-password.view';

/**
 * A card where a user who must change their password enters and confirms a new one, chooses whether
 * to sign out of their other devices, then goes on to their next task, or to `redirectUrlComplete`
 * when none is left. It renders `fallback` until Clerk loads.
 *
 * If the user doesn't need to change their password, it renders nothing and redirects the user to
 * `redirectUrlComplete`. If nobody is signed in when it loads, it redirects to the sign-in page.
 *
 * @example
 * ```tsx
 * <TaskResetPassword redirectUrlComplete='/dashboard' />
 * ```
 */
export function TaskResetPassword({
  fallback,
  elevation,
  ...options
}: TaskResetPasswordProps = {}): ReactElement | null {
  const { model, isSigningOut } = useTaskResetPasswordFlow(options);
  const cardDefaults = useMemo(() => ({ elevation }), [elevation]);
  const [signedInOnLoad, setSignedInOnLoad] = useState<boolean>();

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  if (signedInOnLoad === undefined) {
    setSignedInOnLoad(model.status === 'ready');
  }

  if (model.status === 'unavailable') {
    return signedInOnLoad ? null : <Leave onLeave={model.onLeave} />;
  }

  return (
    <CardContext.Provider value={cardDefaults}>
      <StartedTaskResetPassword
        key={`${model.userId}:${model.sessionId}`}
        model={model}
        isSigningOut={isSigningOut}
      />
    </CardContext.Provider>
  );
}

function StartedTaskResetPassword({
  model,
  isSigningOut,
}: {
  model: TaskResetPasswordReadyModel;
  isSigningOut: boolean;
}) {
  const [startedOnTask] = useState(model.isOnTask);

  if (!startedOnTask) {
    return <Leave onLeave={model.onLeave} />;
  }

  return (
    <ReadyTaskResetPassword
      model={model}
      isSigningOut={isSigningOut}
    />
  );
}

function ReadyTaskResetPassword({
  model,
  isSigningOut,
}: {
  model: TaskResetPasswordReadyModel;
  isSigningOut: boolean;
}) {
  const controller = useTaskResetPasswordController(model, { isSigningOut });
  return <TaskResetPasswordView {...controller} />;
}

function Leave({ onLeave }: { onLeave: () => void }) {
  const [leave] = useState(() => onLeave);
  useEffect(() => leave(), [leave]);
  return null;
}

/** The task as another flow hosts it in its own card: the model, held across a reset or a sign-out. */
export function useTaskResetPasswordFlow(options: TaskResetPasswordModelOptions): TaskResetPasswordHold {
  return useTaskResetPasswordHold(useTaskResetPasswordModel(options));
}

export function taskResetPasswordStatus({ model, isHolding }: TaskResetPasswordHold): AuthTaskStatus {
  if (model.status === 'loading') {
    return 'loading';
  }
  return isHolding ? 'busy' : 'ready';
}

export function TaskResetPasswordContent({ flow }: { flow: TaskResetPasswordHold }): ReactElement | null {
  return flow.model.status === 'ready' ? (
    <ReadyTaskResetPasswordSteps
      key={`${flow.model.userId}:${flow.model.sessionId}`}
      model={flow.model}
      isSigningOut={flow.isSigningOut}
    />
  ) : null;
}

function ReadyTaskResetPasswordSteps({
  model,
  isSigningOut,
}: {
  model: TaskResetPasswordReadyModel;
  isSigningOut: boolean;
}) {
  const {
    renderBranding: _renderBranding,
    applicationLogo: _applicationLogo,
    ...steps
  } = useTaskResetPasswordController(model, { isSigningOut });
  return <TaskResetPasswordSteps {...steps} />;
}
