import type { SignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import { getSignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import { validate as validateComplexity } from '@clerk/shared/internal/clerk-js/passwords/complexity';
import { createLoadZxcvbn } from '@clerk/shared/internal/clerk-js/passwords/loadZxcvbn';
import { createValidatePasswordStrength } from '@clerk/shared/internal/clerk-js/passwords/strength';
import type { ActiveIdentifier } from '@clerk/shared/internal/clerk-js/signUpFormFields';
import { __internal_useClerkSignal, useClerk, useSession } from '@clerk/shared/react';
import type {
  OAuthStrategy,
  PhoneCodeChannel,
  SessionTask,
  SignInFutureResource,
  SignUpFutureResource,
  SignUpInitialValues,
  SignUpProps,
  Web3Strategy,
} from '@clerk/shared/types';
import { useMemo, useRef } from 'react';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import { applicationLogo } from '../../blocks/application-logo';
import type { AuthActionBlockedDetails, AuthEmailLinkStatusValue, AuthProvider } from '../../blocks/auth';
import type { FieldFeedback } from '../../components/form';
import { FormSubmitError } from '../../components/form';
import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useMosaicRouter } from '../../hooks/use-mosaic-router';
import { useMosaicSupportEmail } from '../../hooks/use-mosaic-support-email';
import { useErrorText, useLocale, useMessages } from '../../localization';
import { useRemoveQueryParams, useReturnUrl } from '../../routing/use-router';
import type { AuthSessionPhase } from '../auth-flow/auth-flow.types';
import { passwordFieldFeedback } from '../user-profile/user-profile-password-section/user-profile-password-feedback';
import type { SignUpArrivalQuery } from './sign-up.arrival';
import { signUpAttempt } from './sign-up.attempt.model';
import { signUpNavigation, signUpUrls } from './sign-up.navigation.model';
import type { SignUpRedirectProps } from './sign-up.redirects';
import type { signUpRoutes, SignUpTaskKey } from './sign-up.routes';
import type { SignUpModelScope } from './sign-up.scope.model';
import type { SignUpFields, SignUpLegalConsent } from './sign-up.types';
import { continueCanSatisfy, stepAfterReturn } from './sign-up.utils';
import { oauthProvidersFrom, signUpDetails } from './sign-up-details/sign-up-details.model';
import { signUpEmailLink } from './sign-up-email-link/sign-up-email-link.model';
import { signUpProtect } from './sign-up-protect/sign-up-protect.model';
import { signUpCodeVerification } from './sign-up-verify/sign-up-verify.model';

export interface SignUpDetailsValues {
  emailAddress?: string;
  phoneNumber?: string;
  username?: string;
  password?: string;
  firstName?: string;
  lastName?: string;
  legalAccepted?: boolean;
}

export type SignUpIdentifier = Exclude<ActiveIdentifier, undefined>;

export type SignUpPrefill = Required<
  Pick<SignUpDetailsValues, 'emailAddress' | 'phoneNumber' | 'username' | 'firstName' | 'lastName'>
>;

export interface SignUpModelOptions extends Pick<SignUpProps, 'oidcPrompt'> {
  initialValues?: SignUpInitialValues;
  query: SignUpArrivalQuery;
  unsafeMetadata?: SignUpUnsafeMetadata;
  showOptionalFields?: boolean;
  redirects: SignUpRedirectProps;
  ticket: string | undefined;
  clearTicket: () => void;
}

export interface SignUpAttemptModel {
  id: string | undefined;
  step: SignUpNextStep;
  hasReturnError: boolean;
  ticket: string | undefined;
  redeemTicket: () => Promise<{ result: SignUpCreateResult; emailAddress: string }>;
  forgetTicket: () => void;
  startEnterpriseSso: (connectionId?: string) => Promise<SignUpEnterpriseConnectionsResult | undefined>;
  listEnterpriseConnections: () => Promise<SignUpEnterpriseConnectionsResult>;
  completeReturn: () => Promise<SignUpCreateResult | undefined>;
  reportReturnError: () => Promise<SignUpCreateResult | undefined>;
  emailLinkResult: () => SignUpEmailLinkResult;
  finalize: (created?: string | SignUpFutureResource) => Promise<void>;
  finalizeSignIn: (signedIn: SignUpSignedInResult) => Promise<void>;
  reset: () => Promise<void>;
}

export interface SignUpInstanceModel {
  isSingleSession: boolean;
  signUpMode: 'public' | 'restricted' | 'waitlist';
  afterSignUpUrl: string;
}

export interface SignUpAppModel {
  applicationName: string;
  applicationLogo?: ApplicationLogoProps;
  renderBranding: boolean;
}

export interface SignUpNavigationModel {
  goToSignIn: () => void;
  goToAfterSignUp: () => void;
  joinWaitlist?: () => void;
  emailSupport?: () => void;
}

export interface SignUpEnterpriseConnectionsResult {
  type: 'enterprise_connections';
  connections: readonly AuthProvider[];
}

export interface SignUpWalletsResult {
  type: 'wallets';
  wallets: readonly AuthProvider[];
}

export interface SignUpEmailLinkStatusResult {
  type: 'email_link_status';
  status: Exclude<AuthEmailLinkStatusValue, 'loading'>;
}

export interface SignUpSignedInResult {
  type: 'signed_in';
  /** Where sign-up handed the user to sign-in, which decides where they land and where a task opens. */
  from: 'return' | 'wallet';
  /** The completed sign-in, or the ID of the session the user is already signed in to. */
  session: SignInFutureResource | string;
}

export interface SignUpSignedUpResult {
  type: 'signed_up';
  signUp: SignUpFutureResource;
}

export type SignUpCreateResult =
  | SignUpNextStep
  | { type: 'blocked'; details: AuthActionBlockedDetails }
  | SignUpEnterpriseConnectionsResult
  | SignUpWalletsResult
  | SignUpEmailLinkStatusResult
  | { type: 'session'; sessionId: string }
  | SignUpSignedInResult
  | SignUpSignedUpResult;

export type SignUpEmailLinkResult =
  | SignUpNextStep
  | SignUpEmailLinkStatusResult
  | { type: 'session'; sessionId: string };

export type SignUpEmailLinkOutcome = { type: 'expired' } | { type: 'verified'; result: SignUpCreateResult };

export interface SignUpEmailLinkWait {
  outcome: Promise<SignUpEmailLinkOutcome>;
  cancel: () => void;
}

export interface SignUpEmailLinkModel {
  target: string;
  send: () => Promise<void>;
  wait: () => SignUpEmailLinkWait;
}

export interface SignUpDetailsModel {
  initialIdentifier: SignUpIdentifier;
  canSwitchIdentifier: boolean;
  prefill: SignUpPrefill;
  startFieldsFor: (identifier: SignUpIdentifier, form: { hasEmail: boolean }) => SignUpFields;
  continueFieldsFor: (identifier: SignUpIdentifier) => SignUpFields;
  continueCanSwitchIdentifier: boolean;
  startHiddenValuesFor: (identifier: SignUpIdentifier) => Partial<SignUpPrefill>;
  legalConsent?: SignUpLegalConsent;
  continueLegalConsent?: SignUpLegalConsent;
  validatePassword: (password: string) => Promise<FieldFeedback | undefined>;
  alternativeChannels: Array<AuthProvider & { id: PhoneCodeChannel }>;
  oauthProviders: Array<AuthProvider & { id: OAuthStrategy }>;
  continueOAuthProviders: Array<AuthProvider & { id: OAuthStrategy }>;
  sso: (
    strategy: OAuthStrategy,
    options: { legalAccepted?: boolean; continueSignUp: boolean },
  ) => Promise<SignUpCreateResult | undefined>;
  web3Providers: Array<AuthProvider & { id: Web3Strategy; walletPicker?: 'solana' }>;
  web3: (
    strategy: Web3Strategy,
    options: { legalAccepted?: boolean; walletName?: string },
  ) => Promise<SignUpCreateResult | undefined>;
  listWallets: () => Promise<SignUpWalletsResult>;
  inTicketSignUp: boolean;
  create: (values: SignUpDetailsValues, options?: { channel?: PhoneCodeChannel }) => Promise<SignUpCreateResult>;
  update: (values: SignUpDetailsValues) => Promise<SignUpNextStep>;
}

export interface SignUpVerificationModel {
  target: string;
  needsCode: boolean;
  provider?: string;
  send: (options?: { channel?: PhoneCodeChannel }) => Promise<void>;
  verify: (code: string) => Promise<SignUpNextStep>;
}

export interface SignUpProtectModel {
  challengeId: string | undefined;
  resolve: (options: {
    container: HTMLDivElement;
    setWidgetVisible: (visible: boolean) => Promise<void>;
    expiredReloads: { current: number };
  }) => Promise<SignUpCreateResult>;
}

export interface SignUpReadyModel {
  status: 'ready';
  attempt: SignUpAttemptModel;
  session: AuthSessionPhase<SignUpTaskKey>;
  /** Whether the card shows this session task on its own route, so a task finishing before it leaves it to the card. */
  hostsTask: (task: SessionTask) => boolean;
  instance: SignUpInstanceModel;
  app: SignUpAppModel;
  navigation: SignUpNavigationModel;
  details: SignUpDetailsModel;
  verification: { email: SignUpVerificationModel; phone: SignUpVerificationModel; emailLink?: SignUpEmailLinkModel };
  protect: SignUpProtectModel;
}

export type SignUpModel = { status: 'loading' } | SignUpReadyModel;

export function useSignUpModel({
  initialValues,
  query,
  unsafeMetadata,
  showOptionalFields = false,
  oidcPrompt,
  redirects,
  ticket,
  clearTicket,
}: SignUpModelOptions): SignUpModel {
  const clerk = useClerk();
  const environment = useMosaicEnvironment();
  const router = useMosaicRouter();
  const routeUrl = useReturnUrl<typeof signUpRoutes>();
  const supportEmail = useMosaicSupportEmail();
  const { signUp } = __internal_useClerkSignal('signUp');
  const { signIn } = __internal_useClerkSignal('signIn');
  const { session } = useSession();
  const lastCreated = useRef<string | undefined>(undefined);
  const passwordMessages = useMessages('userProfile').password;
  const genericError = useMessages('errors').generic;
  const locale = useLocale();
  const errorText = useErrorText();
  const pageQuery = router.getSearchParams();
  const removeQueryParams = useRemoveQueryParams();
  const passwordSettings = environment?.userSettings.passwordSettings;
  const moduleManager = clerk.__internal_moduleManager;
  // The same function as `validatePassword` in sign-in's and task-reset-password's models. AGENTS.md (Reuse before you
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

  if (!clerk.loaded || !environment) {
    return { status: 'loading' };
  }

  const { userSettings, displayConfig } = environment;
  const urls = signUpUrls({
    clerk,
    router,
    redirectParams: pageQuery,
    routeUrl,
    displayConfig,
    redirectProps: redirects,
  });
  const providerIds = oauthProvidersFrom(userSettings).map(provider => provider.id);

  const shownStep = (step: SignUpNextStep, resource: SignUpFutureResource): SignUpNextStep => {
    if (step.type === 'fields' && !continueCanSatisfy(resource, providerIds)) {
      return { type: 'unknown' };
    }
    if (step.type === 'unknown' && resource.unverifiedFields.includes('web3_wallet')) {
      return { type: 'start' };
    }
    return step;
  };

  const next = (resource: SignUpFutureResource) => shownStep(getSignUpNextStep(resource), resource);

  const nextAfterReturn = (resource: SignUpFutureResource) =>
    shownStep(stepAfterReturn(getSignUpNextStep(resource), resource.missingFields), resource);

  const sessionPhase = (): AuthSessionPhase<SignUpTaskKey> => {
    if (session === null) {
      return { type: 'none' };
    }
    if (session === undefined) {
      return { type: 'activating' };
    }
    const task = urls.taskInFlow(session.currentTask);
    return task ? { type: 'task', key: task } : { type: 'active' };
  };

  const scope: SignUpModelScope = {
    clerk,
    environment,
    signUp,
    signIn,
    session,
    router,
    query,
    ticket,
    forgetTicket: () => {
      clearTicket();
      removeQueryParams(['__clerk_ticket', '__clerk_invitation_token']);
    },
    unsafeMetadata,
    oidcPrompt,
    next,
    nextAfterReturn,
    urls,
  };
  const step = next(signUp);

  return {
    status: 'ready',
    attempt: signUpAttempt(scope, step),
    session: sessionPhase(),
    hostsTask: task => urls.taskInFlow(task) !== undefined,
    instance: {
      isSingleSession: environment.authConfig.singleSessionMode,
      signUpMode: userSettings.signUp.mode,
      afterSignUpUrl: urls.afterSignUp,
    },
    app: {
      applicationName: displayConfig.applicationName,
      applicationLogo: applicationLogo(displayConfig),
      renderBranding: displayConfig.branded,
    },
    navigation: signUpNavigation(scope, supportEmail),
    // eslint-disable-next-line react/refs -- The builder reads and writes `lastCreated` only inside `create`, when the form is submitted.
    details: signUpDetails(scope, {
      initialValues: { ...initialValues, ...query.initialValues },
      showOptionalFields,
      lastCreated,
      validatePassword,
      passwordMessages,
      locale,
      errorText,
    }),
    protect: signUpProtect(scope),
    verification: {
      ...signUpCodeVerification(scope, step),
      emailLink: userSettings.attributes.email_address?.verifications.includes('email_link')
        ? signUpEmailLink(scope)
        : undefined,
    },
  };
}
