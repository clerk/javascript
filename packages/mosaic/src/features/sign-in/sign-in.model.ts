import { getSignInNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import { warnings } from '@clerk/shared/internal/clerk-js/warnings';
import { isDevelopmentFromPublishableKey } from '@clerk/shared/keys';
import { __internal_useClerkSignal, useClerk, useSession } from '@clerk/shared/react';
import type { PreferredSignInStrategy, SignedInSessionResource, SignInFutureResource } from '@clerk/shared/types';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import { applicationLogo } from '../../blocks/application-logo';
import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useMosaicRouter } from '../../hooks/use-mosaic-router';
import { navigateAfter, taskUrlFor } from '../../utils/redirect';
import type { AuthSessionPhase } from '../auth-flow/auth-flow.types';
import type { SignInRedirectProps } from './sign-in.redirects';
import { signInRedirects } from './sign-in.redirects';
import type { SignInModelScope } from './sign-in.scope.model';
import type { SignInIdentifierField, SignInResult } from './sign-in.types';
import { pickStartingMethod } from './sign-in.utils';
import { signInFactorOne } from './sign-in-factor-one/sign-in-factor-one.model';
import { signInStart } from './sign-in-start/sign-in-start.model';

export interface SignInModelOptions {
  redirects: SignInRedirectProps;
  routing: { routing: 'virtual' | 'path'; path: string };
}

export interface SignInStartModel {
  identifierField: SignInIdentifierField;
  /** Starts a sign-in with the identifier. When Clerk reports a session already exists, returns it as `complete`. */
  create: (identifier: string) => Promise<SignInResult>;
  signUp?: () => void;
  joinWaitlist?: () => void;
}

export interface SignInFactorOneModel {
  identifier: string;
  /** Sends the password to the sign-in the identifier started. A sign-in already complete is returned as it is. */
  attempt: (password: string) => Promise<SignInResult>;
}

export interface SignInReadyModel {
  status: 'ready';
  result: SignInResult;
  session: AuthSessionPhase<never>;
  isSingleSession: boolean;
  app: { applicationName: string; applicationLogo?: ApplicationLogoProps; renderBranding: boolean };
  start: SignInStartModel;
  factorOne: SignInFactorOneModel;
  /** Activates the session and lands on the after-sign-in URL, or on the URL of the session's task. */
  finish: (sessionId: string) => Promise<void>;
  /** Sends a visitor who arrived signed in to the session's task, or to the after-sign-in URL. */
  leave: () => void;
}

export type SignInModel = { status: 'loading' } | SignInReadyModel;

function toResult(signIn: SignInFutureResource, preferred: PreferredSignInStrategy): SignInResult {
  const startingMethod = pickStartingMethod(
    signIn.supportedFirstFactors.map(factor => factor.strategy),
    preferred,
  );
  const step = getSignInNextStep(signIn);
  if (step.type !== 'complete') {
    return { status: step.type, startingMethod };
  }
  return step.createdSessionId
    ? { status: 'complete', sessionId: step.createdSessionId, startingMethod }
    : { status: 'unknown', startingMethod };
}

function toSessionPhase(session: SignedInSessionResource | null | undefined): AuthSessionPhase<never> {
  if (session === null) {
    return { type: 'none' };
  }
  return session === undefined ? { type: 'activating' } : { type: 'active' };
}

export function useSignInModel({ redirects, routing }: SignInModelOptions): SignInModel {
  const clerk = useClerk();
  const environment = useMosaicEnvironment();
  const router = useMosaicRouter();
  const { signIn } = __internal_useClerkSignal('signIn');
  const { session } = useSession();

  if (!clerk.loaded || !environment) {
    return { status: 'loading' };
  }

  const { displayConfig } = environment;
  const preferred = displayConfig.preferredSignInStrategy;
  const urls = signInRedirects(clerk, redirects, routing, router.getSearchParams(), displayConfig);
  const next = (resource: SignInFutureResource) => toResult(resource, preferred);
  const scope: SignInModelScope = { clerk, environment, signIn, router, urls, result: next(signIn), next };

  return {
    status: 'ready',
    result: scope.result,
    session: toSessionPhase(session),
    isSingleSession: environment.authConfig.singleSessionMode,
    app: {
      applicationName: displayConfig.applicationName,
      applicationLogo: applicationLogo(displayConfig),
      renderBranding: displayConfig.branded,
    },
    start: signInStart(scope),
    factorOne: signInFactorOne(scope),
    finish: sessionId =>
      clerk.setActive({
        session: sessionId,
        navigate: navigateAfter(router, urls.afterSignIn, {
          taskUrl: task => taskUrlFor(clerk, task, urls.signIn),
          keepsTask: () => false,
        }),
      }),
    leave: () => {
      const task = session?.currentTask;
      if (task) {
        void router.navigate(taskUrlFor(clerk, task, urls.signIn));
        return;
      }
      if (isDevelopmentFromPublishableKey(clerk.publishableKey)) {
        console.info(warnings.cannotRenderSignInComponentWhenSessionExists);
      }
      void router.navigate(urls.afterSignIn);
    },
  };
}
