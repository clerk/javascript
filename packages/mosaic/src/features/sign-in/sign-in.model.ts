import { isClerkAPIResponseError } from '@clerk/shared/error';
import { ERROR_CODES } from '@clerk/shared/internal/clerk-js/constants';
import { getSignInNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import { warnings } from '@clerk/shared/internal/clerk-js/warnings';
import { isDevelopmentFromPublishableKey } from '@clerk/shared/keys';
import { __internal_useClerkSignal, useClerk, useSession } from '@clerk/shared/react';
import type {
  ClerkAPIError,
  ClientResource,
  PreferredSignInStrategy,
  SignedInSessionResource,
  SignInFactor,
  SignInFutureResource,
} from '@clerk/shared/types';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import { applicationLogo } from '../../blocks/application-logo';
import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useMosaicRouter } from '../../hooks/use-mosaic-router';
import { save } from '../../utils/errors';
import { navigateAfter, taskUrlFor } from '../../utils/redirect';
import type { AuthSessionPhase } from '../auth-flow/auth-flow.types';
import type { SignInRedirectProps } from './sign-in.redirects';
import { signInRedirects } from './sign-in.redirects';
import type { SignInIdentifierField, SignInMethod, SignInResult } from './sign-in.types';
import { pickStartingMethod } from './sign-in.utils';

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

function toMethod({ strategy }: SignInFactor): SignInMethod[] {
  return strategy === 'password' || strategy === 'passkey' ? [{ strategy }] : [];
}

function toResult(signIn: SignInFutureResource, preferred: PreferredSignInStrategy): SignInResult {
  const startingMethod = pickStartingMethod(signIn.supportedFirstFactors.flatMap(toMethod), preferred);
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

function toIdentifierField(identifiers: readonly string[]): SignInIdentifierField {
  if (!identifiers.includes('username')) {
    return 'email';
  }
  return identifiers.includes('email_address') ? 'email-or-username' : 'username';
}

function signedInSessionId(cause: unknown, client: ClientResource): string | null {
  if (!isClerkAPIResponseError(cause)) {
    return null;
  }
  const error: ClerkAPIError | undefined = cause.errors[0];
  if (error?.code === ERROR_CODES.SESSION_EXISTS) {
    return client.lastActiveSessionId;
  }
  return error?.code === 'identifier_already_signed_in' ? (error.meta?.sessionId ?? null) : null;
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

  const { userSettings, displayConfig } = environment;
  const preferred = displayConfig.preferredSignInStrategy;
  const urls = signInRedirects(clerk, redirects, routing, router.getSearchParams(), displayConfig);
  const result = toResult(signIn, preferred);
  const signUpMode = userSettings.signUp.mode;
  const saved = async (run: () => Promise<SignInResult>, field: 'identifier' | 'password') => {
    let next = result;
    await save(async () => {
      next = await run();
    }, [field]);
    return next;
  };

  return {
    status: 'ready',
    result,
    session: toSessionPhase(session),
    isSingleSession: environment.authConfig.singleSessionMode,
    app: {
      applicationName: displayConfig.applicationName,
      applicationLogo: applicationLogo(displayConfig),
      renderBranding: displayConfig.branded,
    },
    start: {
      identifierField: toIdentifierField(userSettings.enabledFirstFactorIdentifiers),
      create: identifier =>
        saved(async () => {
          try {
            return toResult((await clerk.client.signIn.create({ identifier })).__internal_future, preferred);
          } catch (cause) {
            const sessionId = signedInSessionId(cause, clerk.client);
            if (!sessionId) {
              throw cause;
            }
            return { status: 'complete', sessionId, startingMethod: null };
          }
        }, 'identifier'),
      signUp: signUpMode === 'public' ? () => void router.navigate(urls.signUp) : undefined,
      joinWaitlist: signUpMode === 'waitlist' ? () => void router.navigate(urls.waitlist) : undefined,
    },
    factorOne: {
      identifier: signIn.identifier ?? '',
      attempt: password =>
        result.status === 'complete'
          ? Promise.resolve(result)
          : saved(async () => {
              const attempted = await clerk.client.signIn.attemptFirstFactor({ strategy: 'password', password });
              return toResult(attempted.__internal_future, preferred);
            }, 'password'),
    },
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
