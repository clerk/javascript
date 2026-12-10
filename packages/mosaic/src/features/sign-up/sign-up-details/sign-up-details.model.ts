import { getAlternativePhoneCodeProviderData } from '@clerk/shared/alternativePhoneCode';
import { iconImageUrl } from '@clerk/shared/constants';
import type { ClerkError } from '@clerk/shared/error';
import { ClerkRuntimeError, isClerkAPIResponseError } from '@clerk/shared/error';
import { ERROR_CODES } from '@clerk/shared/internal/clerk-js/constants';
import {
  determineActiveFields,
  emailOrPhone,
  getInitialActiveIdentifier,
  showFormFields,
} from '@clerk/shared/internal/clerk-js/signUpFormFields';
import { createWeb3 } from '@clerk/shared/internal/clerk-js/web3';
import { OAUTH_PROVIDERS } from '@clerk/shared/oauth';
import { getPreferredPhoneCodeChannelByCountry } from '@clerk/shared/phone';
import type {
  ClerkAPIError,
  OAuthStrategy,
  PhoneCodeChannel,
  SignUpFutureResource,
  SignUpInitialValues,
  UserSettingsResource,
  Web3Strategy,
} from '@clerk/shared/types';
import { WEB3_PROVIDERS } from '@clerk/shared/web3';

import type { AuthProvider } from '../../../blocks/auth';
import type { FormFieldErrors } from '../../../components/form';
import { FormSubmitError } from '../../../components/form';
import { loadSolanaWallets } from '../../../hooks/use-solana-wallets';
import { save, SaveError } from '../../../utils/errors';
import { isMonochromeProvider } from '../../../utils/provider';
import { passwordError } from '../../user-profile/user-profile-password-section/user-profile-password-errors';
import { completedSignIn } from '../sign-up.attempt.model';
import type {
  SignUpCreateResult,
  SignUpDetailsModel,
  SignUpDetailsValues,
  SignUpIdentifier,
  SignUpPrefill,
} from '../sign-up.model';
import type { SignUpModelScope } from '../sign-up.scope.model';
import { blockedBy, run } from '../sign-up.scope.model';
import type { SignUpFieldName, SignUpFields } from '../sign-up.types';
import { continueFields, missesEitherIdentifier, signUpFieldOrder } from '../sign-up.utils';

const DETAILS_FIELDS = [...signUpFieldOrder, 'legalAccepted'] as const;
const PREFILL_NAMES = ['emailAddress', 'phoneNumber', 'username', 'firstName', 'lastName'] as const;
const OAUTH_PREFIX = /^oauth_(custom_)?/;
const WALLET_REJECTED = 4001;

export interface SignUpDetailsOptions {
  initialValues: SignUpInitialValues;
  showOptionalFields: boolean;
  lastCreated: { current: string | undefined };
  validatePassword: SignUpDetailsModel['validatePassword'];
  passwordMessages: Parameters<typeof passwordError>[2];
  locale: Parameters<typeof passwordError>[3];
  errorText: Parameters<typeof passwordError>[4];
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

export function oauthProvidersFrom(userSettings: UserSettingsResource): Array<AuthProvider & { id: OAuthStrategy }> {
  return userSettings.authenticatableSocialStrategies
    .flatMap(strategy => {
      const known = OAUTH_PROVIDERS.find(provider => provider.strategy === strategy);
      if (known) {
        return [
          {
            id: strategy,
            name: known.name,
            iconUrl: iconImageUrl(known.provider),
            monochromeIcon: isMonochromeProvider(known.provider),
          },
        ];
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

function isNotFound(cause: unknown): boolean {
  return isClerkAPIResponseError(cause) && cause.errors[0]?.code === ERROR_CODES.FORM_IDENTIFIER_NOT_FOUND;
}

function walletRejected(cause: unknown): boolean {
  return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === WALLET_REJECTED;
}

export function signUpDetails(
  scope: SignUpModelScope,
  {
    initialValues,
    showOptionalFields,
    lastCreated,
    validatePassword,
    passwordMessages,
    locale,
    errorText,
  }: SignUpDetailsOptions,
): SignUpDetailsModel {
  const { clerk, environment, signUp, ticket, unsafeMetadata, oidcPrompt, next, urls } = scope;
  const { userSettings, displayConfig } = environment;
  const { attributes } = userSettings;
  const isProgressiveSignUp = userSettings.signUp.progressive;
  const legalConsentRequired = userSettings.signUp.legal_consent_enabled;
  const canSwitchIdentifier = emailOrPhone(attributes, isProgressiveSignUp);
  const oauthProviders = oauthProvidersFrom(userSettings);
  const showForm = showFormFields(userSettings);

  const isShown = (name: SignUpFieldName, required: boolean) =>
    showOptionalFields || required || (canSwitchIdentifier && (name === 'emailAddress' || name === 'phoneNumber'));

  const inTicketSignUp = Boolean(ticket && signUp.id);
  const phoneCodeChannels = ticket ? [] : userSettings.alternativePhoneCodeChannels;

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

  const legalConsent = legalConsentRequired
    ? { termsUrl: displayConfig.termsUrl || undefined, privacyPolicyUrl: displayConfig.privacyPolicyUrl || undefined }
    : undefined;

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
      return completedSignIn(scope, signedIn.__internal_future, 'wallet');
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

  const preferredPhoneChannel = (phoneNumber: string | undefined): PhoneCodeChannel | undefined => {
    const { preferredChannels } = environment.authConfig;
    const preferred =
      phoneNumber && preferredChannels ? getPreferredPhoneCodeChannelByCountry(phoneNumber, preferredChannels) : null;
    return preferred && preferred !== 'sms' ? preferred : undefined;
  };

  return {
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
    legalConsent: showForm ? legalConsent : undefined,
    continueLegalConsent: signUp.missingFields.includes('legal_accepted') ? legalConsent : undefined,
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
        redirectCallbackUrl: urls.callback('ssoCallback'),
        redirectUrl: urls.afterSignUp,
        unsafeMetadata,
        legalAccepted: legalAccepted || undefined,
        oidcPrompt,
      });
      const blocked = continueSignUp ? undefined : blockedBy(result.error);
      if (blocked) {
        return { type: 'blocked', details: blocked };
      }
      await run(() => Promise.resolve(result));
      return undefined;
    },
    web3Providers: inTicketSignUp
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
              monochromeIcon: isMonochromeProvider(provider),
              walletPicker: provider === 'solana' ? provider : undefined,
            },
          ];
        }),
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
  };
}
