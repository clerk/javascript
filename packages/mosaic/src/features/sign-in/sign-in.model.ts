import { allStrategiesButtonsComparator } from '@clerk/shared/internal/clerk-js/factorSorting';
import { getSignInNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import { determineStartingSignInFactor } from '@clerk/shared/internal/clerk-js/startingSignInFactor';
import { warnings } from '@clerk/shared/internal/clerk-js/warnings';
import { isDevelopmentFromPublishableKey } from '@clerk/shared/keys';
import { __internal_useClerkSignal, useClerk, useSession } from '@clerk/shared/react';
import type {
  PreferredSignInStrategy,
  SignedInSessionResource,
  SignInFactor,
  SignInFutureResource,
} from '@clerk/shared/types';
import { isWebAuthnSupported } from '@clerk/shared/webauthn';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import { applicationLogo } from '../../blocks/application-logo';
import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useMosaicRouter } from '../../hooks/use-mosaic-router';
import { useMosaicSupportEmail } from '../../hooks/use-mosaic-support-email';
import { navigateAfter, taskUrlFor } from '../../utils/redirect';
import type { AuthSessionPhase } from '../auth-flow/auth-flow.types';
import type { SignInRedirectProps } from './sign-in.redirects';
import { signInRedirects } from './sign-in.redirects';
import type { SignInModelScope } from './sign-in.scope.model';
import type { SignInCodeMethod, SignInIdentifierField, SignInMethod, SignInResult } from './sign-in.types';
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
  signInId: string | undefined;
  identifier: string;
  startingMethod: SignInMethod | null;
  /** Drawn first-factor methods, in legacy's alternative-methods order. */
  methods: readonly SignInMethod[];
  /** True when the sign-in needs a first factor and FAPI listed none. */
  noMethods: boolean;
  /** The starting method's id when a code is already out on arrival, as `ui`'s `lastPreparedFactorKeyRef` initializes. */
  initialPreparedMethodId: string | null;
  /** Whether opening `method` needs a code sent, given the method id this mount last prepared. */
  needsCode: (method: SignInCodeMethod, preparedMethodId: string | null) => boolean;
  /** Sends a code for the method from the sign-in the identifier started. */
  send: (method: SignInCodeMethod) => Promise<void>;
  /** Checks the password or code against the sign-in the identifier started. A sign-in already complete is returned as it is. */
  verify: (method: SignInMethod, value: string) => Promise<SignInResult>;
  /** The instance's support email, which Get help and no-methods open the mail client to. */
  supportEmail: string;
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

function toMethod(factor: SignInFactor): SignInMethod | null {
  if (factor.strategy === 'password') {
    return { id: 'password', strategy: 'password' };
  }
  if (factor.strategy === 'email_code') {
    return {
      id: `email_code:${factor.emailAddressId}`,
      strategy: 'email_code',
      emailAddressId: factor.emailAddressId,
      identifier: factor.safeIdentifier,
    };
  }
  if (factor.strategy === 'phone_code') {
    return {
      id: `phone_code:${factor.phoneNumberId}`,
      strategy: 'phone_code',
      phoneNumberId: factor.phoneNumberId,
      identifier: factor.safeIdentifier,
    };
  }
  return null;
}

function toResult(signIn: SignInFutureResource, preferred: PreferredSignInStrategy): SignInResult {
  const rawFactors = [...signIn.supportedFirstFactors];
  const factor = determineStartingSignInFactor([...rawFactors], signIn.identifier, preferred, isWebAuthnSupported());
  const startingMethod = factor ? toMethod(factor) : null;
  const methods = rawFactors
    .filter(factor => toMethod(factor) !== null)
    .sort(allStrategiesButtonsComparator)
    .flatMap(factor => toMethod(factor) ?? []);
  const step = getSignInNextStep(signIn);
  const noMethods = step.type === 'first_factor' && rawFactors.length === 0;
  if (step.type !== 'complete') {
    return { status: step.type, startingMethod, methods, noMethods };
  }
  return step.createdSessionId
    ? { status: 'complete', sessionId: step.createdSessionId, startingMethod, methods, noMethods }
    : { status: 'unknown', startingMethod, methods, noMethods };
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
  const supportEmail = useMosaicSupportEmail();
  const router = useMosaicRouter();
  const { signIn } = __internal_useClerkSignal('signIn');
  const { session } = useSession();

  if (!clerk.loaded || !environment || supportEmail === undefined) {
    return { status: 'loading' };
  }

  const { displayConfig } = environment;
  const preferred = displayConfig.preferredSignInStrategy;
  const urls = signInRedirects(clerk, redirects, routing, router.getSearchParams(), displayConfig);
  const next = (resource: SignInFutureResource) => toResult(resource, preferred);
  const scope: SignInModelScope = {
    clerk,
    environment,
    signIn,
    router,
    urls,
    supportEmail,
    result: next(signIn),
    next,
  };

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
