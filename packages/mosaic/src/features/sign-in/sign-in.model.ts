import { AUTH_HINT_CONSENT, AUTH_HINT_PARAM } from '@clerk/shared/internal/clerk-js/constants';
import {
  allStrategiesButtonsComparator,
  backupCodePrefFactorComparator,
} from '@clerk/shared/internal/clerk-js/factorSorting';
import { getSignInNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import { validate as validateComplexity } from '@clerk/shared/internal/clerk-js/passwords/complexity';
import { createLoadZxcvbn } from '@clerk/shared/internal/clerk-js/passwords/loadZxcvbn';
import { createValidatePasswordStrength } from '@clerk/shared/internal/clerk-js/passwords/strength';
import { determineStartingSignInFactor } from '@clerk/shared/internal/clerk-js/startingSignInFactor';
import { warnings } from '@clerk/shared/internal/clerk-js/warnings';
import { isDevelopmentFromPublishableKey } from '@clerk/shared/keys';
import { __internal_useClerkSignal, useClerk, useSession } from '@clerk/shared/react';
import type {
  EmailCodeFactor,
  LoadedClerk,
  OAuthStrategy,
  PhoneCodeFactor,
  PreferredSignInStrategy,
  ResetPasswordCodeFactor,
  SessionTask,
  SignedInSessionResource,
  SignInFactor,
  SignInFutureResource,
  SignInSecondFactor,
} from '@clerk/shared/types';
import { isWebAuthnSupported } from '@clerk/shared/webauthn';
import { useMemo } from 'react';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import { applicationLogo } from '../../blocks/application-logo';
import type { FieldFeedback } from '../../components/form';
import { FormSubmitError } from '../../components/form';
import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useMosaicRouter } from '../../hooks/use-mosaic-router';
import { useMosaicSupportEmail } from '../../hooks/use-mosaic-support-email';
import { useLocale, useMessages } from '../../localization';
import { useReturnUrl } from '../../routing/use-router';
import { navigateAfter, taskUrlFor } from '../../utils/redirect';
import type { AuthSessionPhase } from '../auth-flow/auth-flow.types';
import { passwordFieldFeedback } from '../user-profile/user-profile-password-section/user-profile-password-feedback';
import type { SignInRedirectProps } from './sign-in.redirects';
import { signInRedirects } from './sign-in.redirects';
import { isSignInTaskKey, type signInRoutes, type SignInTaskKey } from './sign-in.routes';
import type { SignInModelScope, SignInProviderProps } from './sign-in.scope.model';
import type {
  SignInCodeMethod,
  SignInFactorOneCodeMethod,
  SignInFactorTwoMethod,
  SignInIdentifierField,
  SignInLanding,
  SignInMethod,
  SignInPasswordOutcome,
  SignInProvider,
  SignInResetMethod,
  SignInResult,
  SignInReturned,
  SignInStatus,
} from './sign-in.types';
import { isCodeMethod, isResetStrategy, showsNewDeviceNotice, startingFactorTwoMethod } from './sign-in.utils';
import { signInFactorOne } from './sign-in-factor-one/sign-in-factor-one.model';
import { signInFactorTwo } from './sign-in-factor-two/sign-in-factor-two.model';
import { signInResetPassword } from './sign-in-reset-password/sign-in-reset-password.model';
import { signInSsoCallback } from './sign-in-sso-callback/sign-in-sso-callback.model';
import { oauthProviders, signInStart } from './sign-in-start/sign-in-start.model';

export interface SignInModelOptions {
  redirects: SignInRedirectProps;
  routing: { routing: 'virtual' | 'path'; path: string };
  provider: SignInProviderProps;
}

export interface SignInStartModel {
  identifierField: SignInIdentifierField;
  /** Starts a sign-in with the identifier. When Clerk reports a session already exists, returns it as `complete`. */
  create: (identifier: string) => Promise<SignInResult>;
  /** The instance's social providers, in `ui`'s order. */
  providers: readonly SignInProvider[];
  /**
   * Starts a new sign-in with the provider and sends the browser to it, with the request `ui` sends. Resolves with
   * nothing once the browser is leaving. When Clerk reports a session already exists, returns it as `complete`.
   */
  sso: (strategy: OAuthStrategy) => Promise<SignInResult | undefined>;
  signUp?: () => void;
  joinWaitlist?: () => void;
}

export interface SignInFactorOneModel {
  signInId: string | undefined;
  identifier: string;
  startingMethod: SignInMethod | null;
  /** Drawn first-factor methods, in legacy's alternative-methods order. */
  methods: readonly SignInMethod[];
  /** True when the sign-in needs a first factor and there is none to offer. */
  noMethods: boolean;
  /** True when factor-one opens on the list of the social providers, with no card under it. */
  opensOnProviders: boolean;
  /** The reset code the forgot-password list offers. */
  resetMethod: SignInResetMethod | null;
  /** The starting method's id when its code is already out on arrival and no other method could hold it. */
  initialPreparedMethodId: string | null;
  /** Whether opening `method` needs a code sent, given the method whose code the sign-in holds. */
  needsCode: (method: SignInFactorOneCodeMethod, preparedMethodId: string | null) => boolean;
  /** Sends a code for the method from the sign-in the identifier started. */
  send: (method: SignInFactorOneCodeMethod) => Promise<void>;
  /** Checks the code against the sign-in the identifier started. A sign-in already complete is returned as it is. */
  verify: (method: SignInFactorOneCodeMethod, code: string) => Promise<SignInResult>;
  /**
   * Checks the password against the sign-in the identifier started. A password FAPI refuses as found in a breach or
   * compromised is a rejection, not an error. A sign-in already complete is returned as it is.
   */
  verifyPassword: (password: string) => Promise<SignInPasswordOutcome>;
  /** The instance's support email, which Get help and no-methods open the mail client to. */
  supportEmail: string;
}

/** The second factor, on `factor-two` and on the new-device check. */
export interface SignInFactorTwoModel {
  signInId: string | undefined;
  startingMethod: SignInFactorTwoMethod | null;
  /** Drawn second-factor methods, in legacy's alternative-methods order. */
  methods: readonly SignInFactorTwoMethod[];
  /** Whether the cards give the reset copy, after a reset code. */
  isResettingPassword: boolean;
  /** The starting method's id when a code is already out on arrival. */
  initialPreparedMethodId: string | null;
  /** Whether opening `method` needs a code sent, given the method id this mount last prepared. */
  needsCode: (method: SignInCodeMethod, preparedMethodId: string | null) => boolean;
  /** Sends a code for the method from the sign-in the identifier started. */
  send: (method: SignInCodeMethod) => Promise<void>;
  /**
   * Checks the code or backup code against the sign-in. A sign-in already complete is returned as it is. It takes the
   * strategy where factor-one's `verify` takes the method. The authenticator app and backup code cards hold no method,
   * and the attempt sends only the strategy and the code.
   */
  verify: (strategy: SignInFactorTwoMethod['strategy'], value: string) => Promise<SignInResult>;
}

/** The new password form, after a reset code or when the sign-in requires a new password. */
export interface SignInResetPasswordModel {
  signInId: string | undefined;
  identifier: string;
  /** True when the sign-in asks for a new password without a reset code, as `ui`'s `ResetPassword` tells them apart. */
  isRequired: boolean;
  /** True when a reset code's new password is set and waits on the second factor, which FAPI applies it after. */
  waitsOnSecondFactor: boolean;
  validatePassword: (password: string) => Promise<FieldFeedback | undefined>;
  /** Sets the new password on the sign-in and returns where the sign-in is now. A sign-in already complete is returned as it is. */
  resetPassword: (values: { password: string; signOutOfOtherSessions: boolean }) => Promise<SignInResult>;
}

/** A provider's return, on `sso-callback`, and its refusal on start. */
export interface SignInSsoCallbackModel {
  /** True when the provider's answer left an error and no session, transfer or signed-in account to settle instead. */
  isRefused: boolean;
  /**
   * The strategy the visitor returned from, such as `oauth_google`, which names the button they clicked. A return that
   * completed the sign-in has left no sign-in on the client, so the client's last strategy names it.
   */
  strategy: string | undefined;
  /**
   * Settles the return in the order of `clerk-js`'s `_handleRedirectCallback`. A provider's new account becomes a
   * sign-up, and a sign-up that needs more leaves for the sign-up URL. An error the provider left, or a failure here,
   * starts the sign-in over as `ui`'s start does and rejects with what to show.
   */
  complete: () => Promise<SignInReturned>;
}

export interface SignInReadyModel {
  status: 'ready';
  result: SignInResult;
  session: AuthSessionPhase<SignInTaskKey>;
  /** Where a finished sign-in lands, and where a task the card shows lands once it is done. */
  afterSignInUrl: string;
  /** Whether the card shows this session task on its own route, so a task finishing before it leaves it to the card. */
  hostsTask: (task: SessionTask) => boolean;
  /** True while `setActive` runs. It starts before `session` says the session is activating. */
  isSetActiveRunning: boolean;
  isSingleSession: boolean;
  forwardsSignedInVisitor: boolean;
  app: { applicationName: string; applicationLogo?: ApplicationLogoProps; renderBranding: boolean };
  start: SignInStartModel;
  factorOne: SignInFactorOneModel;
  factorTwo: SignInFactorTwoModel;
  resetPassword: SignInResetPasswordModel;
  ssoCallback: SignInSsoCallbackModel;
  /** Activates the session and lands on the URL `landing` names, or on the URL of the session's task. */
  finish: (sessionId: string, landing: SignInLanding) => Promise<void>;
  /** Sends a visitor who arrived signed in to the URL of a task the card does not show, or to the after-sign-in URL. */
  leave: () => void;
}

export type SignInModel = { status: 'loading' } | SignInReadyModel;

function toCodeMethod(factor: EmailCodeFactor | PhoneCodeFactor): SignInCodeMethod {
  return factor.strategy === 'email_code'
    ? {
        id: `email_code:${factor.emailAddressId}`,
        strategy: 'email_code',
        emailAddressId: factor.emailAddressId,
        identifier: factor.safeIdentifier,
      }
    : {
        id: `phone_code:${factor.phoneNumberId}`,
        strategy: 'phone_code',
        phoneNumberId: factor.phoneNumberId,
        identifier: factor.safeIdentifier,
      };
}

function toResetMethod(factor: ResetPasswordCodeFactor): SignInResetMethod {
  return factor.strategy === 'reset_password_email_code'
    ? {
        id: `reset_password_email_code:${factor.emailAddressId}`,
        strategy: 'reset_password_email_code',
        emailAddressId: factor.emailAddressId,
        identifier: factor.safeIdentifier,
      }
    : {
        id: `reset_password_phone_code:${factor.phoneNumberId}`,
        strategy: 'reset_password_phone_code',
        phoneNumberId: factor.phoneNumberId,
        identifier: factor.safeIdentifier,
      };
}

function toMethod(factor: SignInFactor): SignInMethod | null {
  if (factor.strategy === 'password') {
    return { id: 'password', strategy: 'password' };
  }
  return factor.strategy === 'email_code' || factor.strategy === 'phone_code' ? toCodeMethod(factor) : null;
}

function isResetFactor(factor: SignInFactor): factor is ResetPasswordCodeFactor {
  return isResetStrategy(factor.strategy);
}

function toFactorTwoMethod(factor: SignInSecondFactor): SignInFactorTwoMethod | null {
  switch (factor.strategy) {
    case 'email_code':
    case 'phone_code':
      return toCodeMethod(factor);
    case 'totp':
    case 'backup_code':
      return { id: factor.strategy, strategy: factor.strategy };
    case 'email_link':
    case 'passkey':
      return null;
  }
}

function toFactorTwo(
  signIn: SignInFutureResource,
  status: SignInStatus,
  hasSecondFactorAttribute: boolean,
): SignInResult['factorTwo'] {
  const toMethods = (factors: readonly SignInSecondFactor[]) => {
    const methods = factors.flatMap(factor => toFactorTwoMethod(factor) ?? []);
    return status === 'client_trust' ? methods.filter(isCodeMethod) : methods;
  };
  return {
    startingMethod: startingFactorTwoMethod(toMethods(signIn.supportedSecondFactors)),
    methods: toMethods([...signIn.supportedSecondFactors].sort(backupCodePrefFactorComparator)),
    showsNewDeviceNotice: showsNewDeviceNotice(status, signIn.clientTrustState, hasSecondFactorAttribute),
  };
}

function toResult(
  signIn: SignInFutureResource,
  preferred: PreferredSignInStrategy,
  hasSecondFactorAttribute: boolean,
  hasProviders: boolean,
): SignInResult {
  const rawFactors = [...signIn.supportedFirstFactors];
  const drawnFactors = rawFactors.filter(factor => toMethod(factor) !== null);
  const factor = determineStartingSignInFactor([...drawnFactors], signIn.identifier, preferred, isWebAuthnSupported());
  const startingMethod = factor ? toMethod(factor) : null;
  const methods = drawnFactors.sort(allStrategiesButtonsComparator).flatMap(factor => toMethod(factor) ?? []);
  const resetFactor = rawFactors.find(isResetFactor);
  const resetMethod = resetFactor ? toResetMethod(resetFactor) : null;
  const step = getSignInNextStep(signIn);
  const drawsNoFactor = step.type === 'first_factor' && drawnFactors.length === 0;
  const opensOnProviders = drawsNoFactor && rawFactors.length > 0 && hasProviders;
  const { status, strategy } = signIn.firstFactorVerification;
  const isResettingPassword = status === 'verified' && isResetStrategy(strategy);
  const factors = {
    startingMethod,
    methods,
    noMethods: drawsNoFactor && !opensOnProviders,
    opensOnProviders,
    resetMethod,
    isResettingPassword,
    factorTwo: toFactorTwo(signIn, step.type, hasSecondFactorAttribute),
  };
  if (step.type !== 'complete') {
    return { status: step.type, ...factors };
  }
  return step.createdSessionId
    ? { status: 'complete', sessionId: step.createdSessionId, ...factors }
    : { status: 'unknown', ...factors };
}

function taskInFlow(clerk: LoadedClerk, task: SessionTask | undefined): SignInTaskKey | undefined {
  return task && isSignInTaskKey(task.key) && !clerk.__internal_getOption('taskUrls')?.[task.key]
    ? task.key
    : undefined;
}

function toSessionPhase(
  clerk: LoadedClerk,
  session: SignedInSessionResource | null | undefined,
): AuthSessionPhase<SignInTaskKey> {
  if (session === null) {
    return { type: 'none' };
  }
  if (session === undefined) {
    return { type: 'activating' };
  }
  const task = taskInFlow(clerk, session.currentTask);
  return task ? { type: 'task', key: task } : { type: 'active' };
}

export function useSignInModel({ redirects, routing, provider }: SignInModelOptions): SignInModel {
  const clerk = useClerk();
  const returnUrl = useReturnUrl<typeof signInRoutes>();
  const environment = useMosaicEnvironment();
  const supportEmail = useMosaicSupportEmail();
  const router = useMosaicRouter();
  const { signIn } = __internal_useClerkSignal('signIn');
  const { session } = useSession();
  const passwordMessages = useMessages('userProfile').password;
  const genericError = useMessages('errors').generic;
  const locale = useLocale();
  const passwordSettings = environment?.userSettings.passwordSettings;
  const moduleManager = clerk.__internal_moduleManager;
  // The same function as `validatePassword` in sign-up's and task-reset-password's models. AGENTS.md (Reuse before you
  // write) asks for one shared answer, and this one has no shared home yet.
  const validatePassword = useMemo(
    () =>
      async (password: string): Promise<FieldFeedback | undefined> => {
        if (!passwordSettings || !moduleManager) {
          throw new FormSubmitError({ message: genericError });
        }
        const complexity = validateComplexity(password, passwordSettings);
        if (Object.keys(complexity).length > 0 || !passwordSettings.show_zxcvbn) {
          return passwordFieldFeedback({ complexity }, passwordSettings, passwordMessages, locale);
        }
        const { loadZxcvbn } = createLoadZxcvbn(moduleManager);
        const strength = createValidatePasswordStrength(passwordSettings)(await loadZxcvbn())(password);
        return passwordFieldFeedback({ complexity, strength }, passwordSettings, passwordMessages, locale);
      },
    [passwordSettings, moduleManager, passwordMessages, genericError, locale],
  );

  if (!clerk.loaded || !environment || supportEmail === undefined) {
    return { status: 'loading' };
  }

  const { displayConfig } = environment;
  const preferred = displayConfig.preferredSignInStrategy;
  const { returnParams, ...redirectUrls } = signInRedirects(
    clerk,
    redirects,
    routing,
    router.getSearchParams(),
    displayConfig,
  );
  const urls = { ...redirectUrls, callback: () => returnUrl('ssoCallback', undefined, { query: returnParams }) };
  const hasSecondFactorAttribute = Object.values(environment.userSettings.attributes).some(
    attribute => attribute.used_for_second_factor,
  );
  const hasProviders = oauthProviders(environment.userSettings).length > 0;
  const next = (resource: SignInFutureResource) =>
    toResult(resource, preferred, hasSecondFactorAttribute, hasProviders);
  const scope: SignInModelScope = {
    clerk,
    environment,
    signIn,
    router,
    urls,
    provider,
    supportEmail,
    result: next(signIn),
    next,
  };

  return {
    status: 'ready',
    result: scope.result,
    session: toSessionPhase(clerk, session),
    afterSignInUrl: urls.afterSignIn,
    hostsTask: task => taskInFlow(clerk, task) !== undefined,
    isSetActiveRunning: clerk.__internal_setActiveInProgress,
    isSingleSession: environment.authConfig.singleSessionMode,
    forwardsSignedInVisitor: router.getSearchParams().get(AUTH_HINT_PARAM) === AUTH_HINT_CONSENT,
    app: {
      applicationName: displayConfig.applicationName,
      applicationLogo: applicationLogo(displayConfig),
      renderBranding: displayConfig.branded,
    },
    start: signInStart(scope),
    factorOne: signInFactorOne(scope),
    factorTwo: signInFactorTwo(scope),
    resetPassword: signInResetPassword(scope, validatePassword),
    ssoCallback: signInSsoCallback(scope),
    finish: (sessionId, landing) =>
      clerk.setActive({
        session: sessionId,
        navigate: navigateAfter(router, urls[landing], {
          taskUrl: task => taskUrlFor(clerk, task, urls.signIn),
          keepsTask: task => Boolean(taskInFlow(clerk, task)),
        }),
      }),
    leave: () => {
      const task = session?.currentTask;
      if (task) {
        void router.navigate(taskUrlFor(clerk, task, urls.signIn));
        return;
      }
      if (environment.authConfig.singleSessionMode && isDevelopmentFromPublishableKey(clerk.publishableKey)) {
        console.info(warnings.cannotRenderSignInComponentWhenSessionExists);
      }
      void router.navigate(urls.afterSignIn);
    },
  };
}
