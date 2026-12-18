'use client';

import type { ReactElement } from 'react';
import { useEffect, useMemo, useState } from 'react';

import { CardContext } from '../../components/card';
import type { AuthTaskStatus } from '../auth-flow/auth-flow.types';
import type { TaskSetupMfaHold, TaskSetupMfaReadyModel } from './task-setup-mfa.controller';
import { useTaskSetupMfaController, useTaskSetupMfaHold } from './task-setup-mfa.controller';
import type { TaskSetupMfaModelOptions } from './task-setup-mfa.model';
import { useTaskSetupMfaModel } from './task-setup-mfa.model';
import type { TaskSetupMFAProps } from './task-setup-mfa.types';
import { TaskSetupMfaSteps, TaskSetupMfaView } from './task-setup-mfa.view';

/**
 * A card where a user who must set up two-step verification adds an authenticator app or a phone
 * number for SMS codes, whichever your app's settings allow, and saves their backup codes. They then
 * go on to their next task, or to `redirectUrlComplete` when none is left. It renders `fallback`
 * until Clerk loads.
 *
 * If the user doesn't need to set up two-step verification, it renders nothing and redirects the user to
 * `redirectUrlComplete`. If nobody is signed in when it loads, it redirects to the sign-in page.
 *
 * @example
 * ```tsx
 * <TaskSetupMFA redirectUrlComplete='/dashboard' />
 * ```
 */
export function TaskSetupMFA({ fallback, elevation, ...options }: TaskSetupMFAProps = {}): ReactElement | null {
  const { model, isSigningOut } = useTaskSetupMfaFlow(options);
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
      <StartedTaskSetupMfa
        key={`${model.userId}:${model.sessionId}`}
        model={model}
        isSigningOut={isSigningOut}
      />
    </CardContext.Provider>
  );
}

function StartedTaskSetupMfa({ model, isSigningOut }: { model: TaskSetupMfaReadyModel; isSigningOut: boolean }) {
  const [startedOnTask] = useState(model.isOnTask);

  if (!startedOnTask) {
    return <Leave onLeave={model.onLeave} />;
  }

  return (
    <ReadyTaskSetupMfa
      model={model}
      isSigningOut={isSigningOut}
    />
  );
}

function ReadyTaskSetupMfa({ model, isSigningOut }: { model: TaskSetupMfaReadyModel; isSigningOut: boolean }) {
  const controller = useTaskSetupMfaController(model, { isSigningOut });
  return <TaskSetupMfaView {...controller} />;
}

function Leave({ onLeave }: { onLeave: () => void }) {
  const [leave] = useState(() => onLeave);
  useEffect(() => leave(), [leave]);
  return null;
}

/** The task as another flow hosts it in its own card: the model, held from adding a method until the user leaves. */
export function useTaskSetupMfaFlow(options: TaskSetupMfaModelOptions): TaskSetupMfaHold {
  return useTaskSetupMfaHold(useTaskSetupMfaModel(options));
}

export function taskSetupMfaStatus({ model, isHolding }: TaskSetupMfaHold): AuthTaskStatus {
  if (model.status === 'loading') {
    return 'loading';
  }
  return isHolding ? 'busy' : 'ready';
}

export function TaskSetupMfaContent({ flow }: { flow: TaskSetupMfaHold }): ReactElement | null {
  return flow.model.status === 'ready' ? (
    <ReadyTaskSetupMfaSteps
      model={flow.model}
      isSigningOut={flow.isSigningOut}
    />
  ) : null;
}

function ReadyTaskSetupMfaSteps({ model, isSigningOut }: { model: TaskSetupMfaReadyModel; isSigningOut: boolean }) {
  const {
    renderBranding: _renderBranding,
    applicationLogo: _applicationLogo,
    ...steps
  } = useTaskSetupMfaController(model, { isSigningOut });
  return <TaskSetupMfaSteps {...steps} />;
}
