import { getAlternativePhoneCodeProviderData } from '@clerk/shared/alternativePhoneCode';
import { iconImageUrl } from '@clerk/shared/constants';
import type { ClerkError } from '@clerk/shared/error';
import { ClerkRuntimeError, isClerkAPIResponseError } from '@clerk/shared/error';
import { actionBlockedDetailsFrom } from '@clerk/shared/internal/clerk-js/actionBlocked';
import { ERROR_CODES, SIGN_UP_INITIAL_VALUE_KEYS } from '@clerk/shared/internal/clerk-js/constants';
import type { SignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import { getSignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import { validate as validateComplexity } from '@clerk/shared/internal/clerk-js/passwords/complexity';
import { createLoadZxcvbn } from '@clerk/shared/internal/clerk-js/passwords/loadZxcvbn';
import { createValidatePasswordStrength } from '@clerk/shared/internal/clerk-js/passwords/strength';
import { runProtectCheck } from '@clerk/shared/internal/clerk-js/protectCheckRunner';
import {
  getClerkQueryParam,
  getInitialValuesFromQueryParams,
  removeClerkQueryParam,
} from '@clerk/shared/internal/clerk-js/queryParams';
import { RedirectUrls } from '@clerk/shared/internal/clerk-js/redirectUrls';
import { buildTaskUrl } from '@clerk/shared/internal/clerk-js/sessionTasks';
import type { ActiveIdentifier } from '@clerk/shared/internal/clerk-js/signUpFormFields';
import {
  determineActiveFields,
  emailOrPhone,
  getInitialActiveIdentifier,
  showFormFields,
} from '@clerk/shared/internal/clerk-js/signUpFormFields';
import { buildURL } from '@clerk/shared/internal/clerk-js/url';
import { createWeb3 } from '@clerk/shared/internal/clerk-js/web3';
import { OAUTH_PROVIDERS } from '@clerk/shared/oauth';
import { getPreferredPhoneCodeChannelByCountry } from '@clerk/shared/phone';
import { Poller } from '@clerk/shared/poller';
import { __internal_useClerkSignal, useClerk, useSession } from '@clerk/shared/react';
import type {
  ClerkAPIError,
  LoadedClerk,
  OAuthStrategy,
  PhoneCodeChannel,
  SessionTask,
  SetActiveNavigate,
  SignInFutureResource,
  SignInStatus,
  SignUpEnterpriseConnectionResource,
  SignUpFutureResource,
  SignUpInitialValues,
  UserSettingsResource,
  Web3Strategy,
} from '@clerk/shared/types';
import { WEB3_PROVIDERS } from '@clerk/shared/web3';
import { useMemo, useRef } from 'react';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import { applicationLogo } from '../../blocks/application-logo';
import type { AuthActionBlockedDetails, AuthEmailLinkStatusValue, AuthProvider } from '../../blocks/auth';
import type { FieldFeedback, FormFieldErrors } from '../../components/form';
import { FormSubmitError } from '../../components/form';
import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import type { MosaicRouter } from '../../hooks/use-mosaic-router';
import { useMosaicRouter } from '../../hooks/use-mosaic-router';
import { useMosaicSupportEmail } from '../../hooks/use-mosaic-support-email';
import { loadSolanaWallets } from '../../hooks/use-solana-wallets';
import { useErrorText, useLocale, useMessages } from '../../localization';
import type { UrlRoutingMode } from '../../routing/url-location';
import type { RoutingMode } from '../../routing/use-mosaic-location';
import { useReturnUrl } from '../../routing/use-router';
import { save, SaveError, UNEXPECTED_ERROR } from '../../utils/errors';
import type { AuthSessionPhase } from '../auth-flow/auth-flow.types';
import { passwordError } from '../user-profile/user-profile-password-section/user-profile-password-errors';
import { passwordFieldFeedback } from '../user-profile/user-profile-password-section/user-profile-password-feedback';
import type { SignUpReturnRoute, SignUpTaskKey } from './sign-up.routes';
import { signUpRoutes } from './sign-up.routes';
import type { SignUpFieldName, SignUpFields, SignUpLegalConsent } from './sign-up.types';
import type { SignUpArrival } from './sign-up.utils';
import {
  continueCanSatisfy,
  continueFields,
  missesEitherIdentifier,
  signUpFieldOrder,
  stepOnArrival,
} from './sign-up.utils';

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

export interface SignUpModelOptions {
  routing: RoutingMode;
  initialValues?: SignUpInitialValues;
  unsafeMetadata?: SignUpUnsafeMetadata;
  showOptionalFields?: boolean;
  ticket: string | undefined;
  clearTicket: () => void;
}

export interface SignUpAttemptModel {
  id: string | undefined;
  step: SignUpNextStep;
  ticket: string | undefined;
  redeemTicket: () => Promise<{ result: SignUpCreateResult; emailAddress: string }>;
  forgetTicket: () => void;
  startEnterpriseSso: (connectionId?: string) => Promise<SignUpEnterpriseConnectionsResult | undefined>;
  listEnterpriseConnections: () => Promise<SignUpEnterpriseConnectionsResult>;
  completeReturn: () => Promise<SignUpCreateResult | undefined>;
  completeEmailLink: () => SignUpCreateResult;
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
  instance: SignUpInstanceModel;
  app: SignUpAppModel;
  navigation: SignUpNavigationModel;
  details: SignUpDetailsModel;
  verification: { email: SignUpVerificationModel; phone: SignUpVerificationModel; emailLink?: SignUpEmailLinkModel };
  protect: SignUpProtectModel;
}

export type SignUpModel = { status: 'loading' } | SignUpReadyModel;

const DETAILS_FIELDS = [...signUpFieldOrder, 'legalAccepted'] as const;

const PREFILL_NAMES = ['emailAddress', 'phoneNumber', 'username', 'firstName', 'lastName'] as const;

const ABSOLUTE_URL = /^https?:\/\//;
const CLERK_PARAM_PREFIX = '__clerk_';
const ENTERPRISE_CONNECTION_REQUIRED = 'enterprise_connection_id_is_required_with_multiple_connections';
const EMAIL_LINK_STATUSES: Partial<Record<string, SignUpEmailLinkStatusResult['status']>> = {
  expired: 'expired',
  client_mismatch: 'client-mismatch',
  transferable: 'transferable',
};
const OAUTH_PREFIX = /^oauth_(custom_)?/;
const SHOWN_RETURN_ERRORS: readonly string[] = [
  ERROR_CODES.NOT_ALLOWED_TO_SIGN_UP,
  ERROR_CODES.OAUTH_ACCESS_DENIED,
  ERROR_CODES.NOT_ALLOWED_ACCESS,
  ERROR_CODES.SAML_USER_ATTRIBUTE_MISSING,
  ERROR_CODES.OAUTH_EMAIL_DOMAIN_RESERVED_BY_SAML,
  ERROR_CODES.USER_LOCKED,
  ERROR_CODES.ENTERPRISE_SSO_USER_ATTRIBUTE_MISSING,
  ERROR_CODES.ENTERPRISE_SSO_EMAIL_ADDRESS_DOMAIN_MISMATCH,
  ERROR_CODES.ENTERPRISE_SSO_HOSTED_DOMAIN_MISMATCH,
  ERROR_CODES.SAML_EMAIL_ADDRESS_DOMAIN_MISMATCH,
  ERROR_CODES.ORGANIZATION_MEMBERSHIP_QUOTA_EXCEEDED_FOR_SSO,
  ERROR_CODES.CAPTCHA_INVALID,
  ERROR_CODES.FRAUD_DEVICE_BLOCKED,
  ERROR_CODES.FRAUD_ACTION_BLOCKED,
  ERROR_CODES.SIGNUP_RATE_LIMIT_EXCEEDED,
  ERROR_CODES.USER_BANNED,
  ERROR_CODES.USER_DEACTIVATED,
];

const WALLET_REJECTED = 4001;

const TRANSFER_ROUTES: Partial<Record<SignInStatus, string>> = {
  needs_first_factor: '/factor-one',
  needs_second_factor: '/factor-two',
  needs_new_password: '/reset-password',
  needs_protect_check: '/protect-check',
};

export function transferRoute(signIn: Pick<SignInFutureResource, 'status' | 'protectCheck'>): string {
  return signIn.protectCheck ? '/protect-check' : (TRANSFER_ROUTES[signIn.status] ?? '');
}

export function taskUrlFor(clerk: LoadedClerk, task: SessionTask, signInUrl: string): string {
  return clerk.__internal_getOption('taskUrls')?.[task.key] ?? buildTaskUrl(task, { base: signInUrl });
}

export function navigateAfter(
  router: MosaicRouter,
  destination: string,
  { taskUrl, keepsTask }: { taskUrl: (task: SessionTask) => string; keepsTask: (task: SessionTask) => boolean },
): SetActiveNavigate {
  return async ({ session: created, decorateUrl }) => {
    const task = created.currentTask;
    if (task) {
      if (!keepsTask(task)) {
        await router.navigate(taskUrl(task));
      }
      return;
    }
    const decorated = decorateUrl(destination);
    if (decorated !== destination && ABSOLUTE_URL.test(decorated)) {
      router.windowNavigate(decorated);
      return;
    }
    await router.navigate(destination);
  };
}

export function signUpResumeUrl(signUpUrl: string, afterSignUpUrl: string): string {
  return buildURL(
    {
      base: signUpUrl,
      searchParams: new URLSearchParams({ sign_up_force_redirect_url: afterSignUpUrl }),
    },
    { stringify: true },
  );
}

function withRedirectParams(routeUrl: string, routing: UrlRoutingMode, redirectParams: URLSearchParams): string {
  const url = new URL(routeUrl);
  if (routing === 'path') {
    url.search = redirectParams.toString();
    return url.toString();
  }
  for (const name of [...url.searchParams.keys()]) {
    if (name.startsWith(CLERK_PARAM_PREFIX)) {
      url.searchParams.delete(name);
    }
  }
  redirectParams.forEach((value, name) => url.searchParams.set(name, value));
  return url.toString();
}

function continueProviders<T extends AuthProvider & { id: OAuthStrategy }>(
  signUp: SignUpFutureResource,
  providers: T[],
): T[] {
  if (signUp.missingFields.length === 1 && signUp.missingFields[0] === 'legal_accepted') {
    return [];
  }
  const missing = providers.filter(provider => signUp.missingFields.includes(provider.id));
  if (missing.length > 0) {
    return missing;
  }
  return signUp.verifications.externalAccount.status === 'verified' ? [] : providers;
}

function oauthProvidersFrom(userSettings: UserSettingsResource): Array<AuthProvider & { id: OAuthStrategy }> {
  return userSettings.authenticatableSocialStrategies
    .flatMap(strategy => {
      const known = OAUTH_PROVIDERS.find(provider => provider.strategy === strategy);
      if (known) {
        return [{ id: strategy, name: known.name, iconUrl: iconImageUrl(known.provider) }];
      }
      const custom = strategy.startsWith('oauth_custom_') ? userSettings.social[strategy] : undefined;
      return custom ? [{ id: strategy, name: custom.name, iconUrl: custom.logo_url || '' }] : [];
    })
    .sort((a, b) => a.id.replace(OAUTH_PREFIX, '').localeCompare(b.id.replace(OAUTH_PREFIX, '')));
}

function toViewFields(
  fields: Partial<Record<string, { required: boolean; disabled?: boolean } | undefined>>,
  isShown: (name: SignUpFieldName, required: boolean) => boolean,
) {
  const result: SignUpFields = {};
  for (const name of signUpFieldOrder) {
    const field = fields[name];
    if (field && isShown(name, field.required)) {
      result[name] = field;
    }
  }
  return result;
}

function emailSupportFor(
  mode: SignUpInstanceModel['signUpMode'],
  address: string | undefined,
): (() => void) | undefined {
  if (mode !== 'restricted' || !address) {
    return undefined;
  }
  return () => window.location.assign(`mailto:${address}`);
}

function blockedBy(error: ClerkError | ClerkAPIError | null): AuthActionBlockedDetails | undefined {
  const blocked = actionBlockedDetailsFrom(error && isClerkAPIResponseError(error) ? error.errors[0] : error);
  if (!blocked) {
    return undefined;
  }
  const { title, description, linkUrl, linkText, traceId } = blocked;
  return { title, description, linkUrl, linkText, traceId };
}

export function ticketFromUrl(): string | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  return getClerkQueryParam('__clerk_ticket') || getClerkQueryParam('__clerk_invitation_token') || undefined;
}

function isNotFound(cause: unknown): boolean {
  return isClerkAPIResponseError(cause) && cause.errors[0]?.code === ERROR_CODES.FORM_IDENTIFIER_NOT_FOUND;
}

function walletRejected(cause: unknown): boolean {
  return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === WALLET_REJECTED;
}

async function run(call: () => Promise<{ error: ClerkError | null }>): Promise<void> {
  const { error } = await call();
  if (error) {
    throw error;
  }
}

export function useSignUpModel({
  routing,
  initialValues: initialValuesProp,
  unsafeMetadata,
  showOptionalFields = false,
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
  const query = router.getSearchParams();
  const initialValues: SignUpInitialValues = {
    ...initialValuesProp,
    ...getInitialValuesFromQueryParams(query.toString(), SIGN_UP_INITIAL_VALUE_KEYS),
  };
  const returnUrl = query.get('redirect_url') ?? undefined;
  const afterSignUpUrl = clerk.buildAfterSignUpUrl({ params: query });
  const afterSignInUrl = clerk.buildAfterSignInUrl({ params: query });
  const signInUrl = () => clerk.buildSignInUrl(returnUrl ? { redirectUrl: returnUrl } : undefined);
  const taskInFlow = (task: SessionTask | undefined): SignUpTaskKey | undefined =>
    task?.key === 'choose-organization' && !clerk.__internal_getOption('taskUrls')?.[task.key] ? task.key : undefined;
  const taskUrl = (task: SessionTask) => taskUrlFor(clerk, task, signInUrl());
  const passwordSettings = environment?.userSettings.passwordSettings;
  const moduleManager = clerk.__internal_moduleManager;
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
  const { attributes } = userSettings;
  const { mode } = userSettings.signUp;
  const isProgressiveSignUp = userSettings.signUp.progressive;
  const legalConsentRequired = userSettings.signUp.legal_consent_enabled;
  const canSwitchIdentifier = emailOrPhone(attributes, isProgressiveSignUp);
  const verifiesEmailByLink = Boolean(attributes.email_address?.verifications.includes('email_link'));
  const oauthProviders = oauthProvidersFrom(userSettings);
  const providerIds = oauthProviders.map(provider => provider.id);
  const showForm = showFormFields(userSettings);

  const next = (resource: SignUpFutureResource, arrival: SignUpArrival = 'action'): SignUpNextStep => {
    const step = stepOnArrival(getSignUpNextStep(resource), resource.missingFields, arrival);
    if (step.type === 'fields' && !continueCanSatisfy(resource, providerIds)) {
      return { type: 'unknown' };
    }
    if (step.type === 'unknown' && resource.unverifiedFields.includes('web3_wallet')) {
      return { type: 'start' };
    }
    return step;
  };

  const sessionPhase = (): AuthSessionPhase<SignUpTaskKey> => {
    if (session === null) {
      return { type: 'none' };
    }
    if (session === undefined) {
      return { type: 'activating' };
    }
    const task = taskInFlow(session.currentTask);
    return task ? { type: 'task', key: task } : { type: 'active' };
  };

  const isShown = (name: SignUpFieldName, required: boolean) =>
    showOptionalFields || required || (canSwitchIdentifier && (name === 'emailAddress' || name === 'phoneNumber'));

  const inTicketSignUp = Boolean(ticket && signUp.id);
  const phoneCodeChannels = ticket ? [] : userSettings.alternativePhoneCodeChannels;
  const forgetTicket = () => {
    clearTicket();
    removeClerkQueryParam('__clerk_ticket');
    removeClerkQueryParam('__clerk_invitation_token');
  };

  const activeFields = (identifier: SignUpIdentifier, hasEmail: boolean) =>
    determineActiveFields({
      attributes,
      activeCommIdentifierType: identifier,
      hasTicket: Boolean(ticket),
      hasEmail,
      isProgressiveSignUp,
      legalConsentRequired,
    });

  const details = (values: SignUpDetailsValues) => ({
    emailAddress: values.emailAddress,
    phoneNumber: values.phoneNumber,
    username: values.username,
    password: values.password,
    firstName: values.firstName,
    lastName: values.lastName,
    legalAccepted: values.legalAccepted,
    unsafeMetadata,
  });

  const fingerprint = ({ password: _password, ...params }: ReturnType<typeof details>) =>
    JSON.stringify([signUp.id, params]);

  const isResubmit = (params: ReturnType<typeof details>) =>
    signUp.status === 'complete' && lastCreated.current === fingerprint(params);

  const usernameBounds = {
    min_length: userSettings.usernameSettings.min_length,
    max_length: userSettings.usernameSettings.max_length,
  };

  const prefill: SignUpPrefill = {
    emailAddress: signUp.emailAddress || initialValues.emailAddress || '',
    phoneNumber: signUp.phoneNumber || initialValues.phoneNumber || '',
    username: signUp.username || initialValues.username || '',
    firstName: signUp.firstName || initialValues.firstName || '',
    lastName: signUp.lastName || initialValues.lastName || '',
  };

  const saveDetails = async (result: { error: ClerkError | null }) => {
    try {
      await save(() => run(() => Promise.resolve(result)), DETAILS_FIELDS, usernameBounds);
    } catch (cause) {
      if (!(cause instanceof SaveError) || !isClerkAPIResponseError(result.error)) {
        throw cause;
      }
      const errors: ClerkAPIError[] = result.error.errors;
      const passwordErrors = errors.filter(error => error.meta?.paramName === 'password');
      if (passwordErrors.length === 0) {
        throw cause;
      }
      const { global, fields } = cause.formError;
      const messages: FormFieldErrors<SignUpDetailsValues> = {};
      for (const name of DETAILS_FIELDS) {
        const error = fields?.[name];
        if (error) {
          messages[name] = errorText(error);
        }
      }
      messages.password = passwordError(
        passwordErrors,
        userSettings.passwordSettings,
        passwordMessages,
        locale,
        errorText,
      );
      throw new FormSubmitError({ message: global && errorText(global), fields: messages });
    }
  };

  const verify = async (attempt: () => Promise<{ error: ClerkError | null }>) => {
    if (signUp.status !== 'complete') {
      await save(() => run(attempt), ['code']);
    }
    return next(signUp);
  };

  const waitForEmailLink = (): SignUpEmailLinkWait => {
    const resource = clerk.client?.signUp;
    const { run: poll, stop } = Poller();
    let cancelled = false;
    const cancel = () => {
      cancelled = true;
      stop();
    };
    const outcome = new Promise<SignUpEmailLinkOutcome>((resolve, reject) => {
      void poll(async () => {
        if (cancelled) {
          stop();
          return;
        }
        try {
          const reloaded = await resource?.reload();
          const verification = reloaded?.verifications.emailAddress;
          if (verification?.status === 'expired') {
            cancel();
            resolve({ type: 'expired' });
          } else if (reloaded && verification?.status === 'verified') {
            cancel();
            resolve({
              type: 'verified',
              result: verification.verifiedFromTheSameClient()
                ? { type: 'email_link_status', status: 'signed-in-other-tab' }
                : next(reloaded.__internal_future),
            });
          }
        } catch (cause) {
          cancel();
          reject(cause instanceof Error ? cause : new Error(String(cause)));
        }
      });
    });
    return { outcome, cancel };
  };

  const callbackUrl = (route: SignUpReturnRoute): string => {
    const redirectParams = new RedirectUrls(
      {
        signInForceRedirectUrl: clerk.__internal_getOption('signInForceRedirectUrl'),
        signInFallbackRedirectUrl: clerk.__internal_getOption('signInFallbackRedirectUrl'),
        signUpForceRedirectUrl: clerk.__internal_getOption('signUpForceRedirectUrl'),
        signUpFallbackRedirectUrl: clerk.__internal_getOption('signUpFallbackRedirectUrl'),
        allowedRedirectOrigins: clerk.__internal_getOption('allowedRedirectOrigins'),
      },
      {},
      query,
    ).toSearchParams();
    if (routing !== 'virtual') {
      return withRedirectParams(routeUrl(route), routing, redirectParams);
    }
    const search = redirectParams.toString();
    return buildURL(
      {
        base: clerk.__internal_getOption('signUpUrl') || displayConfig.signUpUrl,
        hash: `/${signUpRoutes[route]}${search && `?${search}`}`,
      },
      { stringify: true },
    );
  };

  const completeEmailLink = (): SignUpCreateResult => {
    const status = getClerkQueryParam('__clerk_status');
    const createdSessionId = getClerkQueryParam('__clerk_created_session');
    removeClerkQueryParam('__clerk_status');
    removeClerkQueryParam('__clerk_created_session');
    if (status !== 'verified') {
      return { type: 'email_link_status', status: EMAIL_LINK_STATUSES[status ?? ''] ?? 'failed' };
    }
    if (createdSessionId) {
      return clerk.client?.sessions.some(({ id }) => id === createdSessionId)
        ? { type: 'session', sessionId: createdSessionId }
        : { type: 'email_link_status', status: 'signed-in' };
    }
    const returned = next(signUp);
    return returned.type === 'start' ? { type: 'email_link_status', status: 'signed-in-other-tab' } : returned;
  };

  const legalConsent = legalConsentRequired
    ? { termsUrl: displayConfig.termsUrl || undefined, privacyPolicyUrl: displayConfig.privacyPolicyUrl || undefined }
    : undefined;
  const startLegalConsent = showForm ? legalConsent : undefined;
  const continueLegalConsent = signUp.missingFields.includes('legal_accepted') ? legalConsent : undefined;

  const afterActivation = (destination: string, { keepsTaskInFlow }: { keepsTaskInFlow: boolean }) =>
    navigateAfter(router, destination, { taskUrl, keepsTask: task => keepsTaskInFlow && Boolean(taskInFlow(task)) });

  const completedSignIn = async (
    resource: SignInFutureResource,
    from: SignUpSignedInResult['from'],
  ): Promise<SignUpSignedInResult | undefined> => {
    if (resource.status !== 'complete') {
      await router.navigate(buildURL({ base: signInUrl(), hashPath: transferRoute(resource) }, { stringify: true }));
      return undefined;
    }
    return { type: 'signed_in', from, session: resource };
  };

  const web3Providers = inTicketSignUp
    ? []
    : userSettings.web3FirstFactors.flatMap(strategy => {
        const known = WEB3_PROVIDERS.find(provider => provider.strategy === strategy);
        if (!known) {
          return [];
        }
        const { name, provider } = known;
        return [
          {
            id: strategy,
            name,
            iconUrl: iconImageUrl(provider),
            walletPicker: provider === 'solana' ? provider : undefined,
          },
        ];
      });

  const authenticateWithWeb3 = async (
    strategy: Web3Strategy,
    { legalAccepted, walletName }: { legalAccepted?: boolean; walletName?: string },
  ): Promise<SignUpCreateResult | undefined> => {
    const provider = WEB3_PROVIDERS.find(candidate => candidate.strategy === strategy);
    const manager = clerk.__internal_moduleManager;
    const client = clerk.client;
    if (!provider || !manager || !client) {
      throw new ClerkRuntimeError('This wallet provider is unavailable.', { code: 'web3_provider_unavailable' });
    }
    const { getWeb3Identifier, generateWeb3Signature } = createWeb3(manager);
    const identifier = await getWeb3Identifier({ provider: provider.provider, walletName });
    if (!identifier) {
      throw new ClerkRuntimeError('A Web3 Wallet extension cannot be found. Please install one to continue.', {
        code: 'web3_missing_identifier',
      });
    }
    const wallet = { identifier, generateSignature: generateWeb3Signature, strategy, walletName };
    const signedIn = await client.signIn.authenticateWithWeb3(wallet).catch((cause: unknown) => {
      if (isNotFound(cause)) {
        return undefined;
      }
      throw cause;
    });
    if (signedIn) {
      return completedSignIn(signedIn.__internal_future, 'wallet');
    }
    const signedUp = await client.signUp.authenticateWithWeb3({
      ...wallet,
      unsafeMetadata,
      legalAccepted: legalAccepted || undefined,
    });
    const created = signedUp.__internal_future;
    const step = next(created);
    return step.type === 'complete' ? { type: 'signed_up', signUp: created } : step;
  };

  const enterpriseConnections = async (): Promise<AuthProvider[]> => {
    let listed: SignUpEnterpriseConnectionResource[] = [];
    await save(async () => {
      listed = (await clerk.client?.signUp.__experimental_getEnterpriseConnections()) ?? [];
    });
    return listed.map(({ id, name, logoPublicUrl }) => ({ id, name, iconUrl: logoPublicUrl || '' }));
  };

  const listEnterpriseConnections = async (): Promise<SignUpEnterpriseConnectionsResult> => {
    const connections = await enterpriseConnections();
    if (connections.length === 0) {
      throw new SaveError({ global: UNEXPECTED_ERROR });
    }
    return { type: 'enterprise_connections', connections };
  };

  const step = next(signUp);
  const phoneChannel = signUp.verifications.phoneNumber.channel;
  const preferredPhoneChannel = (phoneNumber: string | undefined): PhoneCodeChannel | undefined => {
    const { preferredChannels } = environment.authConfig;
    const preferred =
      phoneNumber && preferredChannels ? getPreferredPhoneCodeChannelByCountry(phoneNumber, preferredChannels) : null;
    return preferred && preferred !== 'sms' ? preferred : undefined;
  };

  return {
    status: 'ready',
    attempt: {
      id: signUp.id,
      step,
      ticket,
      redeemTicket: async () => {
        const { error } = await signUp.ticket({ ticket: ticket ?? '', unsafeMetadata });
        if (error) {
          const blocked = blockedBy(error);
          if (!blocked) {
            throw error;
          }
          return { result: { type: 'blocked', details: blocked }, emailAddress: '' };
        }
        return { result: next(signUp), emailAddress: signUp.emailAddress ?? '' };
      },
      forgetTicket,
      startEnterpriseSso: async connectionId => {
        const result = await signUp.sso({
          strategy: 'enterprise_sso',
          enterpriseConnectionId: connectionId,
          redirectCallbackUrl: callbackUrl('ssoCallback'),
          redirectUrl: afterSignUpUrl,
        });
        const needsConnection =
          result.error !== null &&
          isClerkAPIResponseError(result.error) &&
          result.error.errors[0]?.code === ENTERPRISE_CONNECTION_REQUIRED;
        if (!connectionId && needsConnection) {
          const connections = await enterpriseConnections();
          if (connections.length > 0) {
            return { type: 'enterprise_connections', connections };
          }
        }
        await save(() => run(() => Promise.resolve(result)));
        if (!signUp.verifications.externalAccount.externalVerificationRedirectURL) {
          throw new SaveError({ global: UNEXPECTED_ERROR });
        }
        return undefined;
      },
      listEnterpriseConnections,
      completeReturn: async () => {
        const returned = next(signUp, 'return');
        if (returned.type === 'protect') {
          return returned;
        }
        if (signUp.isTransferable) {
          await run(() => signIn.create({ transfer: true }));
          return completedSignIn(signIn, 'return');
        }
        const existingSession = signUp.existingSession?.sessionId;
        if (existingSession) {
          return { type: 'signed_in', from: 'return', session: existingSession };
        }
        const failure = signUp.verifications.externalAccount.error;
        if (failure) {
          forgetTicket();
          await run(() => signUp.reset());
          const blocked = blockedBy(failure);
          if (blocked) {
            return { type: 'blocked', details: blocked };
          }
          throw new SaveError({
            global: SHOWN_RETURN_ERRORS.includes(failure.code)
              ? { code: failure.code, message: failure.longMessage || failure.message }
              : UNEXPECTED_ERROR,
          });
        }
        if (returned.type === 'start' && session?.currentTask && !taskInFlow(session.currentTask)) {
          return { type: 'signed_in', from: 'return', session: session.id };
        }
        return returned.type === 'enterprise_sso' ? listEnterpriseConnections() : returned;
      },
      completeEmailLink,
      finalize: async created => {
        forgetTicket();
        const navigate = afterActivation(afterSignUpUrl, { keepsTaskInFlow: true });
        if (typeof created === 'string') {
          await clerk.setActive({ session: created, navigate });
          return;
        }
        await run(() => (created ?? signUp).finalize({ navigate }));
      },
      // As in legacy: a return opens a task under sign-up and lands after sign-in, and a wallet sends a task to sign-in and lands after sign-up.
      finalizeSignIn: async ({ from, session }) => {
        const navigate =
          from === 'return'
            ? afterActivation(afterSignInUrl, { keepsTaskInFlow: true })
            : afterActivation(afterSignUpUrl, { keepsTaskInFlow: false });
        if (typeof session === 'string') {
          await clerk.setActive({ session, navigate });
          return;
        }
        await run(() => session.finalize({ navigate }));
      },
      reset: () => {
        forgetTicket();
        return run(() => signUp.reset());
      },
    },
    session: sessionPhase(),
    instance: {
      isSingleSession: environment.authConfig.singleSessionMode,
      signUpMode: mode,
      afterSignUpUrl,
    },
    app: {
      applicationName: displayConfig.applicationName,
      applicationLogo: applicationLogo(displayConfig),
      renderBranding: displayConfig.branded,
    },
    navigation: {
      goToSignIn: () => void router.navigate(signInUrl()),
      goToAfterSignUp: () => {
        const task = session?.currentTask;
        void router.navigate(task ? taskUrl(task) : afterSignUpUrl);
      },
      joinWaitlist:
        mode === 'waitlist'
          ? () =>
              void router.navigate(
                clerk.buildWaitlistUrl(returnUrl ? { initialValues: { redirect_url: returnUrl } } : undefined),
              )
          : undefined,
      emailSupport: emailSupportFor(mode, supportEmail),
    },
    details: {
      initialIdentifier:
        getInitialActiveIdentifier(attributes, isProgressiveSignUp, {
          emailAddress: initialValues.emailAddress ?? undefined,
          phoneNumber: initialValues.phoneNumber ?? undefined,
        }) ?? null,
      canSwitchIdentifier,
      prefill,
      startFieldsFor: (identifier, { hasEmail }) =>
        showForm ? toViewFields(activeFields(identifier, hasEmail), isShown) : {},
      continueFieldsFor: identifier => continueFields(signUp, identifier),
      continueCanSwitchIdentifier: missesEitherIdentifier(signUp),
      startHiddenValuesFor: identifier => {
        const fields = activeFields(identifier, Boolean(prefill.emailAddress));
        const hidden: Partial<SignUpPrefill> = {};
        for (const name of PREFILL_NAMES) {
          const field = fields[name];
          if (field && !isShown(name, field.required) && prefill[name]) {
            hidden[name] = prefill[name];
          }
        }
        return hidden;
      },
      legalConsent: startLegalConsent,
      continueLegalConsent,
      validatePassword,
      inTicketSignUp,
      oauthProviders,
      continueOAuthProviders: continueProviders(signUp, oauthProviders),
      sso: async (strategy, { legalAccepted, continueSignUp }) => {
        let target = signUp;
        if (signUp.id && !continueSignUp && !inTicketSignUp) {
          await run(() => signUp.reset());
          target = clerk.client?.signUp.__internal_future ?? signUp;
        }
        const result = await target.sso({
          strategy,
          redirectCallbackUrl: callbackUrl('ssoCallback'),
          redirectUrl: afterSignUpUrl,
          unsafeMetadata,
          legalAccepted: legalAccepted || undefined,
        });
        const blocked = continueSignUp ? undefined : blockedBy(result.error);
        if (blocked) {
          return { type: 'blocked', details: blocked };
        }
        await run(() => Promise.resolve(result));
        return undefined;
      },
      web3Providers,
      listWallets: async () => ({
        type: 'wallets',
        wallets: (await loadSolanaWallets()).map(({ name, icon }) => ({ id: name, name, iconUrl: icon })),
      }),
      web3: async (strategy, options) => {
        try {
          return await authenticateWithWeb3(strategy, options);
        } catch (cause) {
          const blocked = isClerkAPIResponseError(cause) ? blockedBy(cause) : undefined;
          if (blocked) {
            return { type: 'blocked', details: blocked };
          }
          if (walletRejected(cause)) {
            throw new ClerkRuntimeError('Web3 signature request was rejected by the user.', {
              code: 'web3_signature_request_rejected',
            });
          }
          throw cause;
        }
      },
      alternativeChannels: phoneCodeChannels.flatMap(channel => {
        const provider = getAlternativePhoneCodeProviderData(channel);
        return provider ? [{ id: channel, name: provider.name, iconUrl: iconImageUrl(channel) }] : [];
      }),
      create: async (values, { channel } = {}) => {
        const params = details(values);
        if (isResubmit(params)) {
          return next(signUp);
        }
        const sendOver = channel ?? preferredPhoneChannel(values.phoneNumber);
        const invitation = ticket ? { strategy: 'ticket' as const, ticket } : undefined;
        const phoneCode = sendOver ? { strategy: 'phone_code' as const, channel: sendOver } : undefined;
        const result = await signUp.create({ ...params, ...(invitation ?? phoneCode) });
        lastCreated.current = fingerprint(params);
        const blocked = blockedBy(result.error);
        if (blocked) {
          return { type: 'blocked', details: blocked };
        }
        await saveDetails(result);
        return next(signUp);
      },
      update: async values => {
        if (signUp.status !== 'complete') {
          await saveDetails(await signUp.update(details(values)));
        }
        return next(signUp);
      },
    },
    protect: {
      challengeId: signUp.protectCheck?.token,
      resolve: async ({ container, setWidgetVisible, expiredReloads }) => {
        const challenge = signUp.protectCheck;
        if (challenge) {
          const outcome = await runProtectCheck<SignUpCreateResult>(
            {
              getProtectCheck: () => signUp.protectCheck,
              getResource: () => next(signUp),
              reload: () => clerk.client?.signUp.reload() ?? Promise.resolve(),
              submitProtectCheck: async params => {
                const result = await signUp.submitProtectCheck(params);
                const blocked = blockedBy(result.error);
                if (blocked) {
                  return { type: 'blocked', details: blocked };
                }
                await run(() => Promise.resolve(result));
                return next(signUp);
              },
            },
            challenge,
            {
              container,
              expiredReloads,
              setWidgetVisible,
              loadTimeoutMs:
                clerk.__internal_protectChallengeLoadTimeoutMs ?? environment.protectConfig?.challenge_load_timeout_ms,
            },
          );
          if (outcome.status === 'resolved') {
            return outcome.resource;
          }
        }
        return next(signUp);
      },
    },
    verification: {
      email: {
        target: signUp.emailAddress ?? '',
        needsCode: step.type === 'verify_email' && !step.sent,
        send: () => run(() => signUp.verifications.sendEmailCode()),
        verify: code => verify(() => signUp.verifications.verifyEmailCode({ code })),
      },
      phone: {
        target: signUp.phoneNumber ?? '',
        needsCode: step.type === 'verify_phone' && !step.sent,
        provider: getAlternativePhoneCodeProviderData(phoneChannel)?.name,
        send: ({ channel } = {}) => run(() => signUp.verifications.sendPhoneCode({ channel: channel ?? phoneChannel })),
        verify: code => verify(() => signUp.verifications.verifyPhoneCode({ code })),
      },
      emailLink: verifiesEmailByLink
        ? {
            target: signUp.emailAddress ?? '',
            send: () => run(() => signUp.verifications.sendEmailLink({ verificationUrl: callbackUrl('verify') })),
            wait: waitForEmailLink,
          }
        : undefined,
    },
  };
}
