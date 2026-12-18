import { inBrowser } from '@clerk/shared/browser';
import { type ClerkError, ClerkRuntimeError, isCaptchaError, isClerkAPIResponseError } from '@clerk/shared/error';
import { ERROR_CODES } from '@clerk/shared/internal/clerk-js/constants';
import { createValidatePassword } from '@clerk/shared/internal/clerk-js/passwords/password';
import { Poller } from '@clerk/shared/poller';
import type {
  AttemptEmailAddressVerificationParams,
  AttemptPhoneNumberVerificationParams,
  AttemptVerificationParams,
  AttemptWeb3WalletVerificationParams,
  AuthenticateWithPopupParams,
  AuthenticateWithRedirectParams,
  AuthenticateWithWeb3Params,
  CaptchaWidgetType,
  CreateEmailLinkFlowReturn,
  PrepareEmailAddressVerificationParams,
  PreparePhoneNumberVerificationParams,
  PrepareVerificationParams,
  PrepareWeb3WalletVerificationParams,
  ProtectCheckResource,
  SignUpAuthenticateWithSolanaParams,
  SignUpAuthenticateWithWeb3Params,
  SignUpCreateParams,
  SignUpEnterpriseConnectionJSON,
  SignUpEnterpriseConnectionResource,
  SignUpField,
  SignUpFutureCreateParams,
  SignUpFutureEmailCodeVerifyParams,
  SignUpFutureEmailLinkSendParams,
  SignUpFutureFinalizeParams,
  SignUpFuturePasswordParams,
  SignUpFuturePhoneCodeSendParams,
  SignUpFuturePhoneCodeVerifyParams,
  SignUpFutureResource,
  SignUpFutureSSOParams,
  SignUpFutureSubmitProtectCheckParams,
  SignUpFutureTicketParams,
  SignUpFutureUpdateParams,
  SignUpFutureVerifications as SignUpFutureVerificationsType,
  SignUpFutureWeb3Params,
  SignUpIdentificationField,
  SignUpJSON,
  SignUpJSONSnapshot,
  SignUpResource,
  SignUpStatus,
  SignUpUpdateParams,
  StartEmailLinkFlowParams,
  Web3Provider,
} from '@clerk/shared/types';

import { debugLogger } from '@/utils/debug';

import { getBrowserLocale, getClerkQueryParam, web3 } from '../../utils';
import {
  _authenticateWithPopup,
  _futureAuthenticateWithPopup,
  navigatePopup,
  wrapWithPopupRoutes,
} from '../../utils/authenticateWithPopup';
import { _authenticateWithTransport } from '../../utils/authenticateWithTransport';
import { CaptchaChallenge } from '../../utils/captcha/CaptchaChallenge';
import { normalizeUnsafeMetadata } from '../../utils/resourceParams';
import { runAsyncResourceTask } from '../../utils/runAsyncResourceTask';
import { getBrowserTimezone } from '../../utils/timezone';
import { loadZxcvbn } from '../../utils/zxcvbn';
import {
  clerkInvalidFAPIResponse,
  clerkMissingOptionError,
  clerkVerifyEmailAddressCalledBeforeCreate,
  clerkVerifyWeb3WalletCalledBeforeCreate,
} from '../errors';
import { eventBus } from '../events';
import { ProtectCheckGate } from '../protectCheckGate';
import { type BaseMutateParams, BaseResource, SignUpVerifications } from './internal';

declare global {
  interface Window {
    ethereum: any;
  }
}

export class SignUp extends BaseResource implements SignUpResource {
  pathRoot = '/client/sign_ups';

  id: string | undefined;
  private _status: SignUpStatus | null = null;
  requiredFields: SignUpField[] = [];
  missingFields: SignUpField[] = [];
  optionalFields: SignUpField[] = [];
  unverifiedFields: SignUpIdentificationField[] = [];
  verifications: SignUpVerifications = new SignUpVerifications(null);
  username: string | null = null;
  firstName: string | null = null;
  lastName: string | null = null;
  emailAddress: string | null = null;
  phoneNumber: string | null = null;
  web3wallet: string | null = null;
  externalAccount: any;
  hasPassword = false;
  unsafeMetadata: SignUpUnsafeMetadata = {};
  protectCheck: ProtectCheckResource | null = null;
  createdSessionId: string | null = null;
  createdUserId: string | null = null;
  abandonAt: number | null = null;
  legalAcceptedAt: number | null = null;
  locale: string | null = null;
  timezone: string | null = null;

  /**
   * The current status of the sign-up process.
   *
   * @returns The current sign-up status, or null if no status has been set
   */
  get status(): SignUpStatus | null {
    return this._status;
  }

  /**
   * Sets the sign-up status and logs the transition at debug level.
   *
   * @param value - The new status to set. Can be null to clear the status.
   * @remarks When setting a new status that differs from the previous one,
   * a debug log entry is created showing the transition from the old to new status.
   */
  set status(value: SignUpStatus | null) {
    const previousStatus = this._status;
    this._status = value;

    if (value && previousStatus !== value) {
      debugLogger.debug('SignUp.status', { id: this.id, from: previousStatus, to: value });
    }
  }

  /**
   * @experimental This experimental API is subject to change.
   *
   * An instance of `SignUpFuture`, which has a different API than `SignUp`, intended to be used in custom flows.
   */
  __internal_future: SignUpFuture = new SignUpFuture(this);

  /**
   * @internal Only used for internal purposes, and is not intended to be used directly.
   *
   * This property is used to provide access to underlying Client methods to `SignUpFuture`, which wraps an instance
   * of `SignUp`.
   */
  __internal_basePost = async (
    params?: BaseMutateParams,
    { resolveProtectCheck = true }: { resolveProtectCheck?: boolean } = {},
  ): Promise<this> => {
    await this._basePost(params);
    if (resolveProtectCheck) {
      await ProtectCheckGate.getInstance().resolve(SignUp.clerk, this, params?.action);
    }
    return this;
  };

  /**
   * @internal Only used for internal purposes, and is not intended to be used directly.
   *
   * This property is used to provide access to underlying Client methods to `SignUpFuture`, which wraps an instance
   * of `SignUp`.
   */
  __internal_basePatch = async (
    params?: BaseMutateParams,
    { resolveProtectCheck = true }: { resolveProtectCheck?: boolean } = {},
  ): Promise<this> => {
    await this._basePatch(params);
    if (resolveProtectCheck) {
      await ProtectCheckGate.getInstance().resolve(SignUp.clerk, this, params?.action);
    }
    return this;
  };

  constructor(data: SignUpJSON | SignUpJSONSnapshot | null = null) {
    super();
    this.fromJSON(data);
  }

  create = async (params: SignUpCreateParams): Promise<SignUpResource> => {
    debugLogger.debug('SignUp.create', { id: this.id, strategy: params.strategy });

    let finalParams = { ...params };

    // Inject browser locale if not already provided
    if (!finalParams.locale) {
      const browserLocale = getBrowserLocale();
      if (browserLocale) {
        finalParams.locale = browserLocale;
      }
    }

    if (finalParams.timezone === undefined) {
      const browserTimezone = getBrowserTimezone();
      if (browserTimezone) {
        finalParams.timezone = browserTimezone;
      }
    }

    if (!__BUILD_DISABLE_RHC__ && !this.clientBypass() && !this.shouldBypassCaptchaForAttempt(params)) {
      const captchaChallenge = new CaptchaChallenge(SignUp.clerk);
      const captchaParams = await captchaChallenge.managedOrInvisible({ action: 'signup' });
      if (!captchaParams) {
        throw new ClerkRuntimeError('', { code: 'captcha_unavailable' });
      }
      finalParams = { ...finalParams, ...captchaParams };
    }

    return this._basePost({
      path: this.pathRoot,
      body: normalizeUnsafeMetadata(finalParams),
    });
  };

  prepareVerification = (params: PrepareVerificationParams): Promise<this> => {
    debugLogger.debug('SignUp.prepareVerification', { id: this.id, strategy: params.strategy });
    return this._basePost({
      body: params,
      action: 'prepare_verification',
      coalesce: true,
    });
  };

  attemptVerification = (params: AttemptVerificationParams): Promise<SignUpResource> => {
    debugLogger.debug('SignUp.attemptVerification', { id: this.id, strategy: params.strategy });
    return this._basePost({
      body: params,
      action: 'attempt_verification',
    });
  };

  /**
   * Submits a proof token to resolve a Clerk Protect challenge (`protect_check`) during sign-up.
   *
   * @param params - The proof token parameters.
   * @param params.proofToken - The proof token produced by the Protect challenge SDK.
   * @returns A promise resolving to the updated `SignUp` resource (gate cleared, a chained
   * challenge, or the completed flow).
   */
  submitProtectCheck = (params: { proofToken: string }): Promise<SignUpResource> => {
    debugLogger.debug('SignUp.submitProtectCheck', { id: this.id });
    return this._basePatch({
      action: 'protect_check',
      body: { proof_token: params.proofToken },
    });
  };

  prepareEmailAddressVerification = (params?: PrepareEmailAddressVerificationParams): Promise<SignUpResource> => {
    return this.prepareVerification(params || { strategy: 'email_code' });
  };

  attemptEmailAddressVerification = (params: AttemptEmailAddressVerificationParams): Promise<SignUpResource> => {
    return this.attemptVerification({ ...params, strategy: 'email_code' });
  };

  createEmailLinkFlow = (): CreateEmailLinkFlowReturn<StartEmailLinkFlowParams, SignUpResource> => {
    const { run, stop } = Poller();

    const startEmailLinkFlow = async ({ redirectUrl }: StartEmailLinkFlowParams): Promise<SignUpResource> => {
      if (!this.id) {
        clerkVerifyEmailAddressCalledBeforeCreate('SignUp');
      }
      await this.prepareEmailAddressVerification({
        strategy: 'email_link',
        redirectUrl,
      });

      return new Promise((resolve, reject) => {
        void run(() => {
          return this.reload()
            .then(res => {
              const status = res.verifications.emailAddress.status;
              if (status === 'verified' || status === 'expired') {
                stop();
                resolve(res);
              }
            })
            .catch(err => {
              stop();
              reject(err);
            });
        });
      });
    };

    return { startEmailLinkFlow, cancelEmailLinkFlow: stop };
  };

  preparePhoneNumberVerification = (params?: PreparePhoneNumberVerificationParams): Promise<SignUpResource> => {
    return this.prepareVerification(params || { strategy: 'phone_code' });
  };

  attemptPhoneNumberVerification = (params: AttemptPhoneNumberVerificationParams): Promise<SignUpResource> => {
    return this.attemptVerification({ ...params, strategy: 'phone_code' });
  };

  prepareWeb3WalletVerification = (params?: PrepareWeb3WalletVerificationParams): Promise<SignUpResource> => {
    return this.prepareVerification({ strategy: 'web3_metamask_signature', ...params });
  };

  attemptWeb3WalletVerification = async (params: AttemptWeb3WalletVerificationParams): Promise<SignUpResource> => {
    const { signature, strategy = 'web3_metamask_signature' } = params;
    return this.attemptVerification({ signature, strategy });
  };

  public authenticateWithWeb3 = async (
    params: AuthenticateWithWeb3Params & {
      unsafeMetadata?: SignUpUnsafeMetadata;
      legalAccepted?: boolean;
    },
  ): Promise<SignUpResource> => {
    const {
      generateSignature,
      identifier,
      unsafeMetadata,
      strategy = 'web3_metamask_signature',
      legalAccepted,
      walletName,
    } = params || {};
    const provider = strategy.replace('web3_', '').replace('_signature', '') as Web3Provider;

    if (!(typeof generateSignature === 'function')) {
      clerkMissingOptionError('generateSignature');
    }

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const web3Wallet = identifier || this.web3wallet!;
    await this.create({ web3Wallet, unsafeMetadata, legalAccepted });
    await this.prepareWeb3WalletVerification({ strategy });

    const { message } = this.verifications.web3Wallet;
    if (!message) {
      clerkVerifyWeb3WalletCalledBeforeCreate('SignUp');
    }

    let signature: string;
    try {
      signature = await generateSignature({ identifier, nonce: message, provider, walletName });
    } catch (err) {
      // There is a chance that as a first time visitor when you try to setup and use the
      // Coinbase Wallet from scratch in order to authenticate, the initial generate
      // signature request to be rejected. For this reason we retry the request once more
      // in order for the flow to be able to be completed successfully.
      //
      // error code 4001 means the user rejected the request
      // Reference: https://docs.cdp.coinbase.com/wallet-sdk/docs/errors
      if (provider === 'coinbase_wallet' && err.code === 4001) {
        signature = await generateSignature({ identifier, nonce: message, provider });
      } else {
        throw err;
      }
    }

    return this.attemptWeb3WalletVerification({ signature, strategy });
  };

  public authenticateWithMetamask = async (
    params?: SignUpAuthenticateWithWeb3Params & {
      legalAccepted?: boolean;
    },
  ): Promise<SignUpResource> => {
    const identifier = await web3().getMetamaskIdentifier();
    return this.authenticateWithWeb3({
      identifier,
      generateSignature: web3().generateSignatureWithMetamask,
      unsafeMetadata: params?.unsafeMetadata,
      strategy: 'web3_metamask_signature',
      legalAccepted: params?.legalAccepted,
    });
  };

  public authenticateWithCoinbaseWallet = async (
    params?: SignUpAuthenticateWithWeb3Params,
  ): Promise<SignUpResource> => {
    const identifier = await web3().getCoinbaseWalletIdentifier();
    return this.authenticateWithWeb3({
      identifier,
      generateSignature: web3().generateSignatureWithCoinbaseWallet,
      unsafeMetadata: params?.unsafeMetadata,
      strategy: 'web3_coinbase_wallet_signature',
      legalAccepted: params?.legalAccepted,
    });
  };

  public authenticateWithBase = async (params?: SignUpAuthenticateWithWeb3Params): Promise<SignUpResource> => {
    const identifier = await web3().getBaseIdentifier();
    return this.authenticateWithWeb3({
      identifier,
      generateSignature: web3().generateSignatureWithBase,
      unsafeMetadata: params?.unsafeMetadata,
      strategy: 'web3_base_signature',
      legalAccepted: params?.legalAccepted,
    });
  };

  public authenticateWithOKXWallet = async (params?: SignUpAuthenticateWithWeb3Params): Promise<SignUpResource> => {
    const identifier = await web3().getOKXWalletIdentifier();
    return this.authenticateWithWeb3({
      identifier,
      generateSignature: web3().generateSignatureWithOKXWallet,
      unsafeMetadata: params?.unsafeMetadata,
      strategy: 'web3_okx_wallet_signature',
      legalAccepted: params?.legalAccepted,
    });
  };

  /**
   * Authenticates a user using a Solana Web3 wallet during sign-up.
   *
   * @param params - Configuration for Solana authentication
   * @param params.walletName - The name of the Solana wallet to use (e.g., 'phantom')
   * @param params.unsafeMetadata - Optional unsafe metadata to attach to the user
   * @param params.legalAccepted - Optional flag indicating legal terms acceptance
   * @returns A promise that resolves to the updated SignUp resource
   * @throws {ClerkRuntimeError} If wallet connection fails
   *
   * @example
   * ```typescript
   * await signUp.authenticateWithSolana({
   *   walletName: 'phantom',
   *   legalAccepted: true
   * });
   * ```
   */
  public authenticateWithSolana = async ({
    walletName,
    unsafeMetadata,
    legalAccepted,
  }: SignUpAuthenticateWithSolanaParams): Promise<SignUpResource> => {
    const identifier = await web3().getSolanaIdentifier(walletName);
    return this.authenticateWithWeb3({
      identifier,
      generateSignature: p => web3().generateSignatureWithSolana({ ...p, walletName }),
      unsafeMetadata,
      strategy: 'web3_solana_signature',
      legalAccepted,
      walletName,
    });
  };

  private authenticateWithRedirectOrPopup = async (
    params: AuthenticateWithRedirectParams & {
      unsafeMetadata?: SignUpUnsafeMetadata;
    },
    navigateCallback: (url: URL | string) => void,
  ): Promise<void> => {
    const {
      redirectUrl,
      redirectUrlComplete,
      strategy,
      continueSignUp = false,
      unsafeMetadata,
      emailAddress,
      legalAccepted,
      oidcPrompt,
      slackTeamIdHint,
      enterpriseConnectionId,
    } = params;

    const redirectUrlWithAuthToken = SignUp.clerk.buildUrlWithAuth(redirectUrl);
    const actionCompleteRedirectUrl =
      (strategy?.startsWith('oauth_')
        ? await SignUp.clerk.__internal_prepareBrowserOAuthHandoff?.(redirectUrlComplete, navigateCallback)
        : undefined) ?? redirectUrlComplete;

    const authenticateFn = () => {
      const authParams = {
        strategy,
        redirectUrl: redirectUrlWithAuthToken,
        actionCompleteRedirectUrl,
        unsafeMetadata,
        emailAddress,
        legalAccepted,
        oidcPrompt,
        slackTeamIdHint,
        enterpriseConnectionId,
      };
      return continueSignUp && this.id ? this.update(authParams) : this.create(authParams);
    };

    const { verifications } = await authenticateFn().catch(async e => {
      // If captcha verification failed because the environment has changed, we need
      // to reload the environment and try again one more time with the new environment.
      // If this fails again, we will let the caller handle the error accordingly.
      if (isClerkAPIResponseError(e) && isCaptchaError(e)) {
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        await SignUp.clerk.__internal_environment!.reload();
        return authenticateFn();
      }
      throw e;
    });

    const { externalAccount } = verifications;
    const { status, externalVerificationRedirectURL } = externalAccount;

    if (status === 'unverified' && !!externalVerificationRedirectURL) {
      navigateCallback(externalVerificationRedirectURL);
    } else {
      clerkInvalidFAPIResponse(status, SignUp.fapiClient.buildEmailAddress('support'));
    }
  };

  public authenticateWithRedirect = async (
    params: AuthenticateWithRedirectParams & {
      unsafeMetadata?: SignUpUnsafeMetadata;
    },
  ): Promise<void> => {
    const transport = SignUp.clerk.__internal_oauthTransport;
    if (transport) {
      return _authenticateWithTransport({
        clerk: SignUp.clerk,
        transport,
        resource: this,
        authenticateMethod: this.authenticateWithRedirectOrPopup,
        params,
        callbackParams: params.__internal_callbackParams ?? {},
      });
    }

    return this.authenticateWithRedirectOrPopup(params, SignUp.clerk.__internal_windowNavigate);
  };

  public authenticateWithPopup = async (
    params: AuthenticateWithPopupParams & {
      unsafeMetadata?: SignUpUnsafeMetadata;
    },
  ): Promise<void> => {
    const { popup } = params || {};
    if (!popup) {
      clerkMissingOptionError('popup');
    }

    return _authenticateWithPopup(SignUp.clerk, 'signUp', this.authenticateWithRedirectOrPopup, params, url => {
      navigatePopup(popup, url);
    });
  };

  update = (params: SignUpUpdateParams): Promise<SignUpResource> => {
    return this._basePatch({
      body: normalizeUnsafeMetadata(params),
    });
  };

  upsert = (params: SignUpCreateParams | SignUpUpdateParams): Promise<SignUpResource> => {
    return this.id ? this.update(params) : this.create(params);
  };

  validatePassword: ReturnType<typeof createValidatePassword> = (password, cb) => {
    if (SignUp.clerk.__internal_environment?.userSettings.passwordSettings) {
      return createValidatePassword(loadZxcvbn(), {
        ...SignUp.clerk.__internal_environment?.userSettings.passwordSettings,
        validatePassword: true,
      })(password, cb);
    }
  };

  protected fromJSON(data: SignUpJSON | SignUpJSONSnapshot | null): this {
    if (data) {
      this.id = data.id;
      this.status = data.status;
      this.requiredFields = data.required_fields;
      this.optionalFields = data.optional_fields;
      this.missingFields = data.missing_fields;
      this.unverifiedFields = data.unverified_fields;
      this.verifications = new SignUpVerifications(data.verifications);
      this.protectCheck = data.protect_check
        ? {
            status: data.protect_check.status,
            token: data.protect_check.token,
            sdkUrl: data.protect_check.sdk_url,
            expiresAt: data.protect_check.expires_at,
            uiHints: data.protect_check.ui_hints,
          }
        : null;
      this.username = data.username;
      this.firstName = data.first_name;
      this.lastName = data.last_name;
      this.emailAddress = data.email_address;
      this.phoneNumber = data.phone_number;
      this.hasPassword = data.has_password;
      this.unsafeMetadata = data.unsafe_metadata;
      this.createdSessionId = data.created_session_id;
      this.createdUserId = data.created_user_id;
      this.abandonAt = data.abandon_at;
      this.web3wallet = data.web3_wallet;
      this.legalAcceptedAt = data.legal_accepted_at;
      this.locale = data.locale;
      this.timezone = data.timezone ?? null;
    }

    eventBus.emit('resource:update', { resource: this });
    return this;
  }

  public __internal_updateFromJSON(data: SignUpJSON | SignUpJSONSnapshot | null): this {
    return this.fromJSON(data);
  }

  public __internal_toSnapshot(): SignUpJSONSnapshot {
    return {
      object: 'sign_up',
      id: this.id || '',
      status: this.status || null,
      required_fields: this.requiredFields,
      optional_fields: this.optionalFields,
      missing_fields: this.missingFields,
      unverified_fields: this.unverifiedFields,
      verifications: this.verifications.__internal_toSnapshot(),
      protect_check: this.protectCheck
        ? {
            status: this.protectCheck.status,
            token: this.protectCheck.token,
            sdk_url: this.protectCheck.sdkUrl,
            ...(this.protectCheck.expiresAt !== undefined && { expires_at: this.protectCheck.expiresAt }),
            ...(this.protectCheck.uiHints !== undefined && { ui_hints: this.protectCheck.uiHints }),
          }
        : null,
      username: this.username,
      first_name: this.firstName,
      last_name: this.lastName,
      email_address: this.emailAddress,
      phone_number: this.phoneNumber,
      has_password: this.hasPassword,
      unsafe_metadata: this.unsafeMetadata,
      created_session_id: this.createdSessionId,
      created_user_id: this.createdUserId,
      abandon_at: this.abandonAt,
      web3_wallet: this.web3wallet,
      legal_accepted_at: this.legalAcceptedAt,
      locale: this.locale,
      timezone: this.timezone,
      external_account: this.externalAccount,
      external_account_strategy: this.externalAccount?.strategy,
    };
  }

  private clientBypass() {
    return SignUp.clerk.client?.captchaBypass;
  }

  /**
   * We delegate bot detection to the following providers, instead of relying on turnstile exclusively
   */
  protected shouldBypassCaptchaForAttempt(params: SignUpCreateParams) {
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const captchaOauthBypass = SignUp.clerk.__internal_environment!.displayConfig.captchaOauthBypass;

    // Check for transfer captcha bypass.
    if (params.transfer) {
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const signInVerificationStrategy = SignUp.clerk.client!.signIn.firstFactorVerification.strategy;

      // OAuth transfers: If we delegate captcha detection to OAuth provider,
      // do not show another captcha on sign up.
      if (captchaOauthBypass.some(strategy => strategy === signInVerificationStrategy)) {
        return true;
      }

      // Sign up if missing transfers: We let sign in handle the captcha,
      // do not show another captcha on sign up.
      if (isSignUpIfMissingCaptchaBypassStrategy(signInVerificationStrategy)) {
        return true;
      }
    }

    // OAuth sign ups: If we delegate captcha detection to OAuth provider,
    // do not show another captcha on sign up.
    if (params.strategy && captchaOauthBypass.some(strategy => strategy === params.strategy)) {
      return true;
    }

    return false;
  }

  __experimental_getEnterpriseConnections = (): Promise<SignUpEnterpriseConnectionResource[]> => {
    return BaseResource._fetch({
      path: `/client/sign_ups/${this.id}/enterprise_connections`,
      method: 'GET',
    }).then(res => {
      const enterpriseConnections = res?.response as unknown as SignUpEnterpriseConnectionJSON[];

      return enterpriseConnections.map(enterpriseConnection => new SignUpEnterpriseConnection(enterpriseConnection));
    });
  };
}

/**
 * Returns true if the given strategy is one where captcha is already handled
 * by the sign-in attempt with sign up if missing, so a subsequent sign-up should
 * not show another captcha. Matches email_link, email_code, phone_code, and any
 * web3 wallet strategy. This should be kept in sync with `validateSignUpIfMissing`
 * in the backend.
 */
const SIGN_UP_IF_MISSING_CAPTCHA_BYPASS_STRATEGIES = new Set(['email_link', 'email_code', 'phone_code']);

export function isSignUpIfMissingCaptchaBypassStrategy(strategy: string | null): boolean {
  if (!strategy) {
    return false;
  }
  return SIGN_UP_IF_MISSING_CAPTCHA_BYPASS_STRATEGIES.has(strategy) || strategy.startsWith('web3_');
}

type SignUpFutureVerificationsMethods = Pick<
  SignUpFutureVerifications,
  | 'sendEmailCode'
  | 'verifyEmailCode'
  | 'sendEmailLink'
  | 'waitForEmailLinkVerification'
  | 'sendPhoneCode'
  | 'verifyPhoneCode'
>;

class SignUpFutureVerifications implements SignUpFutureVerificationsType {
  #resource: SignUp;

  sendEmailCode: SignUpFutureVerificationsType['sendEmailCode'];
  verifyEmailCode: SignUpFutureVerificationsType['verifyEmailCode'];
  sendEmailLink: SignUpFutureVerificationsType['sendEmailLink'];
  waitForEmailLinkVerification: SignUpFutureVerificationsType['waitForEmailLinkVerification'];
  sendPhoneCode: SignUpFutureVerificationsType['sendPhoneCode'];
  verifyPhoneCode: SignUpFutureVerificationsType['verifyPhoneCode'];

  constructor(resource: SignUp, methods: SignUpFutureVerificationsMethods) {
    this.#resource = resource;
    this.sendEmailCode = methods.sendEmailCode;
    this.verifyEmailCode = methods.verifyEmailCode;
    this.sendEmailLink = methods.sendEmailLink;
    this.waitForEmailLinkVerification = methods.waitForEmailLinkVerification;
    this.sendPhoneCode = methods.sendPhoneCode;
    this.verifyPhoneCode = methods.verifyPhoneCode;
  }

  get emailAddress() {
    return this.#resource.verifications.emailAddress;
  }

  get phoneNumber() {
    return this.#resource.verifications.phoneNumber;
  }

  get web3Wallet() {
    return this.#resource.verifications.web3Wallet;
  }

  get externalAccount() {
    return this.#resource.verifications.externalAccount;
  }

  get emailLinkVerification() {
    if (!inBrowser()) {
      return null;
    }

    const status = getClerkQueryParam('__clerk_status') as 'verified' | 'expired' | 'failed' | 'client_mismatch';
    const createdSessionId = getClerkQueryParam('__clerk_created_session');

    if (!status || !createdSessionId) {
      return null;
    }

    const verifiedFromTheSameClient =
      status === 'verified' &&
      typeof SignUp.clerk.client !== 'undefined' &&
      SignUp.clerk.client.sessions.some(s => s.id === createdSessionId);

    return {
      status,
      createdSessionId,
      verifiedFromTheSameClient,
    };
  }
}

class SignUpFuture implements SignUpFutureResource {
  verifications: SignUpFutureVerifications;

  #canBeDiscarded = false;
  readonly #resource: SignUp;

  constructor(resource: SignUp) {
    this.#resource = resource;
    this.verifications = new SignUpFutureVerifications(this.#resource, {
      sendEmailCode: this.sendEmailCode.bind(this),
      verifyEmailCode: this.verifyEmailCode.bind(this),
      sendEmailLink: this.sendEmailLink.bind(this),
      waitForEmailLinkVerification: this.waitForEmailLinkVerification.bind(this),
      sendPhoneCode: this.sendPhoneCode.bind(this),
      verifyPhoneCode: this.verifyPhoneCode.bind(this),
    });
  }

  get id() {
    return this.#resource.id;
  }

  get requiredFields() {
    return this.#resource.requiredFields;
  }

  get optionalFields() {
    return this.#resource.optionalFields;
  }

  get missingFields() {
    return this.#resource.missingFields;
  }

  get status() {
    // @TODO hooks-revamp: Consolidate this fallback val with stateProxy
    return this.#resource.status || 'missing_requirements';
  }

  get username() {
    return this.#resource.username;
  }

  get firstName() {
    return this.#resource.firstName;
  }

  get lastName() {
    return this.#resource.lastName;
  }

  get emailAddress() {
    return this.#resource.emailAddress;
  }

  get phoneNumber() {
    return this.#resource.phoneNumber;
  }

  get web3Wallet() {
    return this.#resource.web3wallet;
  }

  get hasPassword() {
    return this.#resource.hasPassword;
  }

  get unsafeMetadata() {
    return this.#resource.unsafeMetadata;
  }

  get createdSessionId() {
    return this.#resource.createdSessionId;
  }

  get createdUserId() {
    return this.#resource.createdUserId;
  }

  get abandonAt() {
    return this.#resource.abandonAt;
  }

  get legalAcceptedAt() {
    return this.#resource.legalAcceptedAt;
  }

  get locale() {
    return this.#resource.locale;
  }

  get timezone() {
    return this.#resource.timezone;
  }

  get unverifiedFields() {
    return this.#resource.unverifiedFields;
  }

  get protectCheck() {
    return this.#resource.protectCheck;
  }

  get isTransferable() {
    // TODO: we can likely remove the error code check as the status should be sufficient
    return (
      this.#resource.verifications.externalAccount.status === 'transferable' &&
      this.#resource.verifications.externalAccount.error?.code === ERROR_CODES.EXTERNAL_ACCOUNT_EXISTS
    );
  }

  get existingSession() {
    if (
      (this.#resource.verifications.externalAccount.status === 'failed' ||
        this.#resource.verifications.externalAccount.status === 'unverified') &&
      this.#resource.verifications.externalAccount.error?.code === 'identifier_already_signed_in' &&
      this.#resource.verifications.externalAccount.error?.meta?.sessionId
    ) {
      return { sessionId: this.#resource.verifications.externalAccount.error?.meta?.sessionId };
    }

    return undefined;
  }

  get canBeDiscarded() {
    return this.#canBeDiscarded;
  }

  private shouldBypassCaptchaForAttempt(params: { strategy?: string; transfer?: boolean }) {
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const captchaOauthBypass = SignUp.clerk.__internal_environment!.displayConfig.captchaOauthBypass;

    // Check for transfer captcha bypass.
    if (params.transfer) {
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const signInVerificationStrategy = SignUp.clerk.client!.signIn.firstFactorVerification.strategy;

      // OAuth transfers: If we delegate captcha detection to OAuth provider,
      // do not show another captcha on sign up.
      if (captchaOauthBypass.some(strategy => strategy === signInVerificationStrategy)) {
        return true;
      }

      // Sign up if missing transfers: We let sign in handle the captcha,
      // do not show another captcha on sign up.
      if (isSignUpIfMissingCaptchaBypassStrategy(signInVerificationStrategy)) {
        return true;
      }
    }

    // OAuth sign ups: If we delegate captcha detection to OAuth provider,
    // do not show another captcha on sign up.
    if (params.strategy && captchaOauthBypass.some(strategy => strategy === params.strategy)) {
      return true;
    }

    return false;
  }

  private async getCaptchaToken(params: { strategy?: string; transfer?: boolean } = {}): Promise<{
    captchaToken?: string;
    captchaWidgetType?: CaptchaWidgetType;
    captchaError?: unknown;
  }> {
    if (__BUILD_DISABLE_RHC__ || SignUp.clerk.client?.captchaBypass || this.shouldBypassCaptchaForAttempt(params)) {
      return {
        captchaToken: undefined,
        captchaWidgetType: undefined,
        captchaError: undefined,
      };
    }

    const captchaChallenge = new CaptchaChallenge(SignUp.clerk);
    const response = await captchaChallenge.managedOrInvisible({ action: 'signup' });
    if (!response) {
      throw new Error('Captcha challenge failed');
    }

    const { captchaError, captchaToken, captchaWidgetType } = response;
    return { captchaToken, captchaWidgetType, captchaError };
  }

  private async _create(params: SignUpFutureCreateParams): Promise<void> {
    const { captchaToken, captchaWidgetType, captchaError } = await this.getCaptchaToken(params);
    const timezone = params.timezone ?? getBrowserTimezone();

    const body: Record<string, unknown> = {
      transfer: params.transfer,
      captchaToken,
      captchaWidgetType,
      captchaError,
      ...params,
      unsafeMetadata: params.unsafeMetadata ? normalizeUnsafeMetadata(params.unsafeMetadata) : undefined,
      locale: params.locale ?? getBrowserLocale(),
      ...(timezone !== null ? { timezone } : {}),
    };

    await this.#resource.__internal_basePost({ path: this.#resource.pathRoot, body });
  }

  async create(params: SignUpFutureCreateParams): Promise<{ error: ClerkError | null }> {
    return runAsyncResourceTask(this.#resource, async () => {
      await this._create(params);
    });
  }

  async update(params: SignUpFutureUpdateParams): Promise<{ error: ClerkError | null }> {
    return runAsyncResourceTask(this.#resource, async () => {
      const body: Record<string, unknown> = {
        ...params,
        unsafeMetadata: params.unsafeMetadata ? normalizeUnsafeMetadata(params.unsafeMetadata) : undefined,
      };

      await this.#resource.__internal_basePatch({ body });
    });
  }

  async password(params: SignUpFuturePasswordParams): Promise<{ error: ClerkError | null }> {
    return runAsyncResourceTask(this.#resource, async () => {
      const { captchaToken, captchaWidgetType, captchaError } = await this.getCaptchaToken();

      const body: Record<string, unknown> = {
        strategy: 'password',
        captchaToken,
        captchaWidgetType,
        captchaError,
        ...params,
        unsafeMetadata: params.unsafeMetadata ? normalizeUnsafeMetadata(params.unsafeMetadata) : undefined,
      };

      if (this.#resource.id) {
        await this.#resource.__internal_basePatch({ body });
      } else {
        // Inject browser locale and timezone only when creating the sign-up, so an existing
        // sign-up's values are not overwritten on update.
        body.locale = params.locale ?? getBrowserLocale();
        const timezone = getBrowserTimezone();
        if (timezone !== null) {
          body.timezone = timezone;
        }
        await this.#resource.__internal_basePost({ path: this.#resource.pathRoot, body });
      }
    });
  }

  async sendEmailCode(): Promise<{ error: ClerkError | null }> {
    return runAsyncResourceTask(this.#resource, async () => {
      await this.#resource.__internal_basePost({
        body: { strategy: 'email_code' },
        action: 'prepare_verification',
        coalesce: true,
      });
    });
  }

  async verifyEmailCode(params: SignUpFutureEmailCodeVerifyParams): Promise<{ error: ClerkError | null }> {
    const { code } = params;
    return runAsyncResourceTask(this.#resource, async () => {
      await this.#resource.__internal_basePost({
        body: { strategy: 'email_code', code },
        action: 'attempt_verification',
      });
    });
  }

  async sendPhoneCode(params?: SignUpFuturePhoneCodeSendParams): Promise<{ error: ClerkError | null }> {
    const { channel = 'sms' } = params || {};
    return runAsyncResourceTask(this.#resource, async () => {
      await this.#resource.__internal_basePost({
        body: { strategy: 'phone_code', channel },
        action: 'prepare_verification',
        coalesce: true,
      });
    });
  }

  async verifyPhoneCode(params: SignUpFuturePhoneCodeVerifyParams): Promise<{ error: ClerkError | null }> {
    const { code } = params;
    return runAsyncResourceTask(this.#resource, async () => {
      await this.#resource.__internal_basePost({
        body: { strategy: 'phone_code', code },
        action: 'attempt_verification',
      });
    });
  }

  async sendEmailLink(params: SignUpFutureEmailLinkSendParams): Promise<{ error: ClerkError | null }> {
    const { verificationUrl } = params;
    return runAsyncResourceTask(this.#resource, async () => {
      let absoluteVerificationUrl = verificationUrl;
      try {
        new URL(verificationUrl);
      } catch {
        absoluteVerificationUrl = window.location.origin + verificationUrl;
      }

      await this.#resource.__internal_basePost({
        body: { strategy: 'email_link', redirectUrl: absoluteVerificationUrl },
        action: 'prepare_verification',
        coalesce: true,
      });
    });
  }

  async waitForEmailLinkVerification(): Promise<{ error: ClerkError | null }> {
    return runAsyncResourceTask(this.#resource, async () => {
      const { run, stop } = Poller();
      await new Promise((resolve, reject) => {
        void run(() => {
          return this.#resource
            .reload()
            .then(res => {
              const status = res.verifications.emailAddress.status;
              if (status === 'verified' || status === 'expired') {
                stop();
                resolve(res);
              }
            })
            .catch(err => {
              stop();
              reject(err);
            });
        });
      });
    });
  }

  async sso(params: SignUpFutureSSOParams): Promise<{ error: ClerkError | null }> {
    const {
      strategy,
      redirectUrl,
      redirectCallbackUrl,
      unsafeMetadata,
      legalAccepted,
      oidcPrompt,
      slackTeamIdHint,
      enterpriseConnectionId,
      emailAddress,
      popup,
      locale,
    } = params;
    return runAsyncResourceTask(this.#resource, async () => {
      const { captchaToken, captchaWidgetType, captchaError } = await this.getCaptchaToken({ strategy });

      let redirectUrlComplete = redirectUrl;
      try {
        new URL(redirectUrl);
      } catch {
        redirectUrlComplete = window.location.origin + redirectUrl;
      }

      const routes = {
        redirectUrl: SignUp.clerk.buildUrlWithAuth(redirectCallbackUrl),
        actionCompleteRedirectUrl: redirectUrlComplete,
      };
      if (popup) {
        const wrappedRoutes = wrapWithPopupRoutes(SignUp.clerk, {
          redirectCallbackUrl: routes.redirectUrl,
          redirectUrl: redirectUrlComplete,
        });
        routes.redirectUrl = wrappedRoutes.redirectCallbackUrl;
        routes.actionCompleteRedirectUrl = wrappedRoutes.redirectUrl;
      } else if (strategy?.startsWith('oauth_')) {
        routes.actionCompleteRedirectUrl =
          (await SignUp.clerk.__internal_prepareBrowserOAuthHandoff?.(redirectUrlComplete)) ?? redirectUrlComplete;
      }

      const authenticateFn = () => {
        const body: Record<string, unknown> = {
          strategy,
          ...routes,
          unsafeMetadata,
          legalAccepted,
          oidcPrompt,
          slackTeamIdHint,
          enterpriseConnectionId,
          emailAddress,
          captchaToken,
          captchaWidgetType,
          captchaError,
          locale,
        };
        if (this.#resource.id) {
          return this.#resource.__internal_basePatch({ body }, { resolveProtectCheck: false });
        }
        // Inject browser locale and timezone only when creating the sign-up, so an existing
        // sign-up's values are not overwritten on update.
        body.locale = locale ?? getBrowserLocale();
        const browserTimezone = getBrowserTimezone();
        if (browserTimezone !== null) {
          body.timezone = browserTimezone;
        }
        return this.#resource.__internal_basePost(
          { path: this.#resource.pathRoot, body },
          { resolveProtectCheck: false },
        );
      };

      await authenticateFn().catch(async e => {
        if (isClerkAPIResponseError(e) && isCaptchaError(e)) {
          // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
          await SignUp.clerk.__internal_environment!.reload();
          return authenticateFn();
        }
        throw e;
      });

      const pendingHandOff = () => {
        const { status, externalVerificationRedirectURL } = this.#resource.verifications.externalAccount;
        return status === 'unverified' ? externalVerificationRedirectURL : null;
      };
      const resolveChallenge = () => ProtectCheckGate.getInstance().resolve(SignUp.clerk, this.#resource);

      if (this.#resource.protectCheck && !pendingHandOff()) {
        await resolveChallenge();
      }

      const externalVerificationRedirectURL = pendingHandOff();

      if (externalVerificationRedirectURL) {
        if (popup) {
          await _futureAuthenticateWithPopup(SignUp.clerk, { popup, externalVerificationRedirectURL });
          // Pick up the modified SignUp resource
          await this.#resource.reload();
          await resolveChallenge();
        } else {
          SignUp.clerk.__internal_windowNavigate(externalVerificationRedirectURL);
        }
      }
    });
  }

  async web3(params: SignUpFutureWeb3Params): Promise<{ error: ClerkError | null }> {
    const { strategy, unsafeMetadata, legalAccepted, firstName, lastName, locale } = params;
    const provider = strategy.replace('web3_', '').replace('_signature', '') as Web3Provider;

    return runAsyncResourceTask(this.#resource, async () => {
      let identifier;
      let generateSignature;
      switch (provider) {
        case 'metamask':
          identifier = await web3().getMetamaskIdentifier();
          generateSignature = web3().generateSignatureWithMetamask;
          break;
        case 'coinbase_wallet':
          identifier = await web3().getCoinbaseWalletIdentifier();
          generateSignature = web3().generateSignatureWithCoinbaseWallet;
          break;
        case 'base':
          identifier = await web3().getBaseIdentifier();
          generateSignature = web3().generateSignatureWithBase;
          break;
        case 'okx_wallet':
          identifier = await web3().getOKXWalletIdentifier();
          generateSignature = web3().generateSignatureWithOKXWallet;
          break;
        default:
          throw new Error(`Unsupported Web3 provider: ${provider}`);
      }

      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const web3Wallet = identifier || this.#resource.web3wallet!;
      await this._create({ web3Wallet, unsafeMetadata, legalAccepted, firstName, lastName, locale });
      await this.#resource.__internal_basePost({
        body: { strategy },
        action: 'prepare_verification',
        coalesce: true,
      });

      const { message } = this.#resource.verifications.web3Wallet;
      if (!message) {
        clerkVerifyWeb3WalletCalledBeforeCreate('SignUp');
      }

      let signature: string;
      try {
        signature = await generateSignature({ identifier, nonce: message });
      } catch (err) {
        // There is a chance that as a first time visitor when you try to setup and use the
        // Coinbase Wallet from scratch in order to authenticate, the initial generate
        // signature request to be rejected. For this reason we retry the request once more
        // in order for the flow to be able to be completed successfully.
        //
        // error code 4001 means the user rejected the request
        // Reference: https://docs.cdp.coinbase.com/wallet-sdk/docs/errors
        if (provider === 'coinbase_wallet' && err.code === 4001) {
          signature = await generateSignature({ identifier, nonce: message });
        } else {
          throw err;
        }
      }

      await this.#resource.__internal_basePost({
        body: { signature, strategy },
        action: 'attempt_verification',
      });
    });
  }

  /**
   * Submits a proof token to resolve a Clerk Protect challenge (`protect_check`) during sign-up.
   *
   * @param params - The proof token parameters.
   * @param params.proofToken - The proof token produced by the Protect challenge SDK.
   * @returns A promise resolving to `{ error }` — `null` on success, otherwise the encountered error.
   */
  async submitProtectCheck(params: SignUpFutureSubmitProtectCheckParams): Promise<{ error: ClerkError | null }> {
    return runAsyncResourceTask(this.#resource, async () => {
      await this.#resource.__internal_basePatch({
        action: 'protect_check',
        body: { proof_token: params.proofToken },
      });
    });
  }

  async ticket(params?: SignUpFutureTicketParams): Promise<{ error: ClerkError | null }> {
    const ticket = params?.ticket ?? getClerkQueryParam('__clerk_ticket');
    return this.create({ ...params, strategy: 'ticket', ticket: ticket ?? undefined });
  }

  async finalize(params?: SignUpFutureFinalizeParams): Promise<{ error: ClerkError | null }> {
    const { navigate } = params || {};
    return runAsyncResourceTask(this.#resource, async () => {
      if (!this.#resource.createdSessionId) {
        throw new Error('Cannot finalize sign-up without a created session.');
      }

      this.#canBeDiscarded = true;
      await SignUp.clerk.setActive({ session: this.#resource.createdSessionId, navigate });
    });
  }

  /**
   * Resets the current sign-up attempt by clearing all local state back to null.
   * Unlike other methods, this does NOT emit resource:fetch with 'fetching' status,
   * allowing for smooth UI transitions without loading states.
   */
  reset(): Promise<{ error: ClerkError | null }> {
    if (!SignUp.clerk.client) {
      throw new Error('Cannot reset sign-up without a client.');
    }
    this.#canBeDiscarded = true;
    SignUp.clerk.client.resetSignUp();
    return Promise.resolve({ error: null });
  }
}

class SignUpEnterpriseConnection extends BaseResource implements SignUpEnterpriseConnectionResource {
  id!: string;
  name!: string;
  provider!: string;
  logoPublicUrl: string | null = null;

  constructor(data: SignUpEnterpriseConnectionJSON) {
    super();
    this.fromJSON(data);
  }

  protected fromJSON(data: SignUpEnterpriseConnectionJSON | null): this {
    if (data) {
      this.id = data.id;
      this.name = data.name;
      this.provider = data.provider;
      this.logoPublicUrl = data.logo_public_url ?? null;
    }

    return this;
  }
}
