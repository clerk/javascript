'use client';

import type { ReactElement } from 'react';
import { useEffect, useMemo, useState } from 'react';

import { CardContext } from '../../components/card';
import type { TaskResetPasswordReadyModel } from './task-reset-password.controller';
import { useTaskResetPasswordController, useTaskResetPasswordHold } from './task-reset-password.controller';
import { useTaskResetPasswordModel } from './task-reset-password.model';
import type { TaskResetPasswordProps } from './task-reset-password.types';
import { TaskResetPasswordView } from './task-reset-password.view';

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
  const liveModel = useTaskResetPasswordModel(options);
  const model = useTaskResetPasswordHold(liveModel);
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
      />
    </CardContext.Provider>
  );
}

function StartedTaskResetPassword({ model }: { model: TaskResetPasswordReadyModel }) {
  const [startedOnTask] = useState(model.isOnTask);

  if (!startedOnTask) {
    return <Leave onLeave={model.onLeave} />;
  }

  return <ReadyTaskResetPassword model={model} />;
}

function ReadyTaskResetPassword({ model }: { model: TaskResetPasswordReadyModel }) {
  const controller = useTaskResetPasswordController(model);
  return <TaskResetPasswordView {...controller} />;
}

function Leave({ onLeave }: { onLeave: () => void }) {
  const [leave] = useState(() => onLeave);
  useEffect(() => leave(), [leave]);
  return null;
}
