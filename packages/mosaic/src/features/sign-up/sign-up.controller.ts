import type { SignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import { useEffect, useLayoutEffect } from 'react';

import { usePendingAction } from '../../hooks/use-pending-action';
import type { ErrorDescription } from '../../localization';
import { useErrorText } from '../../localization';
import { setup } from '../../machine/setup';
import type { ErrorInvokeEvent } from '../../machine/types';
import { useMachine } from '../../machine/use-machine';
import type { MosaicLocationOptions } from '../../routing/use-mosaic-location';
import { useRouterScope } from '../../routing/use-router';
import { toLocalizableError } from '../../utils/errors';
import type { SignUpFlowModel, SignUpReadyModel } from './sign-up.model';
import type { SignUpRoute } from './sign-up.routes';
import { detailsRouteFor, routeFor, shownRoute, signUpRoutes } from './sign-up.routes';
import type { SignUpScreen, SignUpViewProps } from './sign-up.types';
import { useSignUpDetailsController } from './sign-up-details/sign-up-details.controller';

interface FinishContext {
  frozenModel: SignUpReadyModel | null;
  isLeaving: boolean;
  error: ErrorDescription | undefined;
}

type FinishEvent = { type: 'FINISH'; frozenModel: SignUpReadyModel };

const finish = setup<FinishContext, FinishEvent>();

const finishMachine = finish.createMachine({
  id: 'signUpFinish',
  initial: 'idle',
  context: {
    frozenModel: null,
    isLeaving: false,
    error: undefined,
  },
  states: {
    idle: {
      on: {
        FINISH: {
          target: 'finishing',
          actions: finish.assign<FinishEvent>((_, event) => ({ frozenModel: event.frozenModel, error: undefined })),
        },
      },
    },
    finishing: {
      invoke: finish.fromPromise(context => context.frozenModel?.flow.finalize() ?? Promise.resolve(), {
        onDone: { target: 'handingOff' },
        onError: {
          target: 'idle',
          actions: finish.assign<ErrorInvokeEvent>((_, event) => ({
            frozenModel: null,
            error: toLocalizableError(event.error),
          })),
        },
      }),
    },
    handingOff: {
      always: {
        guard: context => !context.isLeaving,
        target: 'idle',
        actions: finish.assign(() => ({ frozenModel: null })),
      },
    },
  },
});

function screenFor(route: SignUpRoute | undefined, flow: SignUpFlowModel): SignUpScreen {
  if (route === undefined || route === 'enterpriseConnections' || route === 'protectCheck') {
    return 'startOver';
  }
  if (route !== 'start') {
    return route;
  }
  if (flow.actionBlocked) {
    return 'actionBlocked';
  }
  return flow.mode === 'public' ? 'start' : flow.mode;
}

type SignUpControllerResult = Omit<
  SignUpViewProps,
  'applicationName' | 'applicationLogoUrl' | 'taskChooseOrganization'
>;

export function useSignUpController(
  liveModel: SignUpReadyModel,
  options: MosaicLocationOptions,
): SignUpControllerResult {
  const { route, go } = useRouterScope(signUpRoutes, { ...options, root: 'start' });
  const actions = usePendingAction<'startOver'>();
  const errorText = useErrorText();
  const isLeaving = liveModel.flow.step.type === 'leaving';
  const [finishSnapshot, sendFinish, finishActor] = useMachine(finishMachine, { context: { isLeaving } });

  // TODO: If a second feature needs `recheck()` after its injected context changes, propose an opt-in recheck in
  // `useMachine`, in its own PR, so both controllers drop this effect.
  useLayoutEffect(() => {
    finishActor.recheck();
  }, [isLeaving, finishActor]);

  const model = finishSnapshot.context.frozenModel ?? liveModel;
  const { flow, app, navigation, verification } = model;
  const isFinishing = finishSnapshot.value !== 'idle';
  const shown = shownRoute(route, flow.step);
  const screen = screenFor(shown, flow);

  // A route the step does not allow is replaced with the screen that is shown, so the stored route, and the
  // address bar once the URL routing modes land (#10780), never keeps it. Replacing leaves no history entry.
  // TODO: Once #10780 lands, move this replace into `useRouterScope` as a guard option, so sign-in and sign-up
  // share one owner redirect instead of each keeping an effect.
  useEffect(() => {
    if (shown !== undefined && shown !== route) {
      go(shown, {}, { replace: true });
    }
  }, [shown, route, go]);

  // TODO: With a URL routing mode (#10780) a reload can mount on a sign-up that is already complete. Finalize it
  // here, once per mount.
  const next = (nextStep: SignUpNextStep) => {
    if (nextStep.type === 'complete') {
      sendFinish({ type: 'FINISH', frozenModel: model });
      return;
    }
    const nextRoute = routeFor(nextStep, route);
    if (nextRoute) {
      go(nextRoute);
    }
  };

  const finishError = finishSnapshot.context.error ? errorText(finishSnapshot.context.error) : undefined;
  const screenError = finishError ?? actions.error;
  const details = useSignUpDetailsController(model.details, {
    purpose: screen === 'continue' ? 'continue' : 'start',
    isBusy: actions.isPending || isFinishing,
    globalErrorMessage: screenError,
    onNext: next,
    onSignIn: navigation.goToSignIn,
  });
  const verify = {
    onNext: next,
    isPending: isFinishing,
    globalErrorMessage: finishError,
    onEditIdentifier: () => go(detailsRouteFor(route)),
  };

  return {
    screen,
    attempt: flow.signUpId,
    start: details.start,
    continue: details.continue,
    verifyEmail: { ...verify, verification: verification.email },
    verifyPhone: { ...verify, verification: verification.phone },
    restricted: {
      globalErrorMessage: details.error ?? screenError,
      onEmailSupport: app.supportEmail ? () => window.location.assign(`mailto:${app.supportEmail}`) : undefined,
      onJoinWaitlist: navigation.joinWaitlist,
      onSignIn: navigation.goToSignIn,
    },
    actionBlocked: flow.actionBlocked,
    onStartOver: () =>
      void actions.run('startOver', async () => {
        await flow.reset();
        details.reset();
        go('start');
      }),
  };
}
