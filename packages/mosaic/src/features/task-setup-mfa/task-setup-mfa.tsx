'use client';

import type { ReactElement, ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';

import type { CardElevationProps } from '../../components/card';
import { CardContext } from '../../components/card';
import type { TaskSetupMfaReadyModel } from './task-setup-mfa.controller';
import { useTaskSetupMfaController } from './task-setup-mfa.controller';
import type { TaskSetupMfaModelOptions } from './task-setup-mfa.model';
import { useTaskSetupMfaModel } from './task-setup-mfa.model';
import { TaskSetupMfaView } from './task-setup-mfa.view';

export interface TaskSetupMFAProps extends TaskSetupMfaModelOptions, CardElevationProps {
  /** Rendered while Clerk loads. */
  fallback?: ReactNode;
}

/**
 * A card where a user who must set up two-step verification adds an authenticator app or a phone
 * number for SMS codes, whichever your app's settings allow, and saves their backup codes. They then
 * go on to their next task, or to `redirectUrlComplete` when none is left. It renders `fallback`
 * until Clerk answers.
 *
 * If the user doesn't need to set up two-step verification, it renders nothing and sends them to
 * `redirectUrlComplete`. If nobody is signed in, it sends them to sign-in.
 *
 * @example
 * ```tsx
 * <TaskSetupMFA redirectUrlComplete='/dashboard' />
 * ```
 */
export function TaskSetupMFA({ fallback, elevation, ...options }: TaskSetupMFAProps = {}): ReactElement | null {
  const model = useTaskSetupMfaModel(options);
  const cardDefaults = useMemo(() => ({ elevation }), [elevation]);

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  if (model.status === 'unavailable') {
    return <Leave onLeave={model.onLeave} />;
  }

  return (
    <CardContext.Provider value={cardDefaults}>
      <StartedTaskSetupMfa
        key={`${model.userId}:${model.sessionId}`}
        model={model}
      />
    </CardContext.Provider>
  );
}

function StartedTaskSetupMfa({ model }: { model: TaskSetupMfaReadyModel }) {
  const [startedOnTask] = useState(model.isOnTask);

  if (!startedOnTask) {
    return <Leave onLeave={model.onLeave} />;
  }

  return <ReadyTaskSetupMfa model={model} />;
}

function ReadyTaskSetupMfa({ model }: { model: TaskSetupMfaReadyModel }) {
  const controller = useTaskSetupMfaController(model);
  return <TaskSetupMfaView {...controller} />;
}

function Leave({ onLeave }: { onLeave: () => void }) {
  const [leave] = useState(() => onLeave);
  useEffect(() => leave(), [leave]);
  return null;
}
