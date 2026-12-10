import { useState } from 'react';

import type { ErrorDescription } from '../../localization';
import { useErrorText } from '../../localization';
import { setup } from '../../machine/setup';
import type { ErrorInvokeEvent, StateMachine } from '../../machine/types';
import { useMachine } from '../../machine/use-machine';
import { useRouteGuard } from '../../routing/use-route-guard';
import type { RouterScope } from '../../routing/use-router';
import { toLocalizableError } from '../../utils/errors';
import type { AuthFinalizeStatus } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import { useRouteMove } from '../auth-flow/use-route-move';
import type { SignInArrival } from './sign-in.arrival';
import { signInArrival } from './sign-in.arrival';
import type { SignInReadyModel } from './sign-in.model';
import type { SignInRoute, signInRoutes } from './sign-in.routes';
import { correctRoute, nextFor } from './sign-in.routes';
import type { SignInResult, SignInScreenFlow } from './sign-in.types';

interface FlowContext {
  arrivalIntent: SignInArrival['intent'];
  leave: () => void;
  finish: (sessionId: string) => Promise<void>;
  sessionId: string;
  frozenModel: SignInReadyModel | null;
  error: ErrorDescription | undefined;
}

type Finish = { type: 'FINISH'; sessionId: string; frozenModel: SignInReadyModel };

type FlowEvent = Finish | { type: 'DISMISS' };

const flow = setup<FlowContext, FlowEvent>();

const startFinishing = {
  FINISH: {
    target: 'finishing' as const,
    actions: flow.assign<Finish>((_, { sessionId, frozenModel }) => ({ sessionId, frozenModel })),
  },
};

const FIRST_STATE = { visit: 'signingIn', leave: 'leaving' } as const satisfies Record<SignInArrival['intent'], string>;

const flowMachine = flow.createMachine({
  id: 'signInFlow',
  initial: context => FIRST_STATE[context.arrivalIntent],
  context: {
    arrivalIntent: 'visit',
    leave: () => {},
    finish: () => Promise.resolve(),
    sessionId: '',
    frozenModel: null,
    error: undefined,
  },
  states: {
    signingIn: { on: startFinishing },
    leaving: { entry: context => context.leave() },
    finishing: {
      invoke: flow.fromPromise(context => context.finish(context.sessionId), {
        onDone: { target: 'signedIn' },
        onError: {
          target: 'failed',
          actions: flow.assign<ErrorInvokeEvent>((_, event) => ({
            frozenModel: null,
            error: toLocalizableError(event.error),
          })),
        },
      }),
    },
    failed: {
      exit: flow.assign(() => ({ error: undefined })),
      on: { ...startFinishing, DISMISS: 'signingIn' },
    },
    signedIn: { on: startFinishing },
  },
});

type FlowState = typeof flowMachine extends StateMachine<FlowContext, FlowEvent, infer State> ? State : never;

const FINALIZE_STATUS: Record<FlowState, AuthFinalizeStatus> = {
  signingIn: 'idle',
  leaving: 'idle',
  finishing: 'running',
  failed: 'failed',
  signedIn: 'succeeded',
};

type SignInController =
  | { status: 'hidden' }
  | {
      status: 'ready';
      screen: SignInRoute;
      model: SignInReadyModel;
      start: SignInScreenFlow;
      factorOne: SignInScreenFlow & { onEditIdentifier: () => void };
    };

export function useSignInController(
  liveModel: SignInReadyModel,
  { router: { route, go } }: { router: RouterScope<typeof signInRoutes> },
): SignInController {
  const errorText = useErrorText();
  const [arrival] = useState(() =>
    signInArrival({ session: liveModel.session, isSingleSession: liveModel.isSingleSession }),
  );
  const [snapshot, send] = useMachine(flowMachine, {
    context: { arrivalIntent: arrival.intent, leave: liveModel.leave, finish: liveModel.finish },
  });
  const override = sessionOverride({
    session: liveModel.session,
    sessionOnArrival: arrival.sessionOnArrival,
    arrivedForResult: false,
    isShowingResult: false,
    finalizeStatus: FINALIZE_STATUS[snapshot.value],
    isSingleSession: liveModel.isSingleSession,
    isTaskLoaded: true,
    isSignedOutOnly: true,
  });
  const isHolding = override.type === 'hold';
  const model = isHolding ? (snapshot.context.frozenModel ?? liveModel) : liveModel;
  const screen = correctRoute(route, override, model.result);
  const { moveTo, isMoving } = useRouteMove(route, go);

  useRouteGuard({ route, go }, screen);

  if (override.type === 'leave' || override.type === 'done') {
    return { status: 'hidden' };
  }

  const onNext = (result: SignInResult) => {
    const next = nextFor(result, screen);
    switch (next.type) {
      case 'route':
        moveTo(next.route, undefined);
        return;
      case 'finish':
        send({ type: 'FINISH', sessionId: next.sessionId, frozenModel: model });
        return;
      case 'stay':
        return;
    }
  };
  const { error } = snapshot.context;
  const screenFlow: SignInScreenFlow = {
    isPending: isHolding || isMoving,
    globalErrorMessage: error && errorText(error),
    onSubmit: () => send({ type: 'DISMISS' }),
    onNext,
  };

  return {
    status: 'ready',
    screen,
    model,
    start: screenFlow,
    factorOne: {
      ...screenFlow,
      onEditIdentifier: () => {
        send({ type: 'DISMISS' });
        go('start');
      },
    },
  };
}
