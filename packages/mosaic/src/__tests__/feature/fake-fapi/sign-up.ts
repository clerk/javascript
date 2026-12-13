import type {
  ClerkAPIErrorJSON,
  OrganizationMembershipJSON,
  PhoneCodeChannel,
  SignInFirstFactorJSON,
  SignUpEnterpriseConnectionJSON,
  SignUpField,
  SignUpIdentificationField,
  Web3Strategy,
} from '@clerk/shared/types';
import { http, HttpResponse } from 'msw';

import {
  fapiEmailAddress,
  type FapiEnvironment,
  fapiPhoneNumber,
  fapiSession,
  fapiSignIn,
  fapiSignUp,
  fapiUnpreparedVerification,
  fapiUser,
  fapiVerification,
  fapiWeb3Wallet,
} from '../fapi';
import type { ClientJSON, SessionJSON, SignInJSON, SignUpJSON, SignUpVerificationJSON } from '../wire';
import { envelope, missing, VERIFICATION_CODE } from './shared';

type Identifier = 'email_address' | 'phone_number';
type ProtectCheckOrigin = 'create' | 'update' | 'attemptVerification' | 'oauth_callback';
type VerifiedField = Identifier | 'web3_wallet';

export interface FakeSignUpSeed {
  takenEmailAddresses?: string[];
  enterpriseDomains?: string[];
  enterpriseConnectionCount?: number;
  enterpriseConnectionListing?: 'feature_not_enabled' | 'empty';
  enterpriseSsoRejected?: FakeEnterpriseSsoRejection;
  sessionTasks?: SessionJSON['tasks'];
  blocked?: Record<string, string>;
  weakPasswords?: Record<string, string[]>;
  protectChecks?: number;
  protectCheckOn?: ProtectCheckOrigin;
  protectCheckExpired?: boolean;
  protectCheckResolvedElsewhere?: boolean;
  protectCheckBlocked?: Record<string, string>;
  protectCheckScript?: string;
  whatsAppEnabled?: boolean;
  whatsAppQuotaExceeded?: boolean;
  tickets?: Record<string, FakeTicket>;
  oauth?: Record<string, FakeOAuthAccount>;
  emailLinkRedirectUrl?: string;
  existingWallets?: string[];
  googleOneTap?: Record<string, FakeOAuthAccount>;
}

export type FakeOAuthAccount =
  | { emailAddress: string; firstName?: string; lastName?: string; emailVerified?: boolean }
  | { existingUser: FakeExistingUser }
  | { signedInSession: string }
  | { error: { code: string; message: string; meta?: ClerkAPIErrorJSON['meta'] } };

export interface FakeExistingUser {
  emailAddress: string;
  signInStatus?:
    | 'complete'
    | 'needs_first_factor'
    | 'needs_second_factor'
    | 'needs_new_password'
    | 'needs_protect_check';
}

export interface FakeEnterpriseSsoRejection {
  connectionId?: string;
  code: string;
  message: string;
}

export type FakeTicket = { emailAddress: string } | 'expired';

export interface FakeSignUpState {
  takenEmailAddresses: string[];
  enterpriseDomains: string[];
  enterpriseConnectionCount: number;
  enterpriseConnectionListing?: 'feature_not_enabled' | 'empty';
  enterpriseSsoRejected?: FakeEnterpriseSsoRejection;
  sessionTasks: SessionJSON['tasks'];
  blocked?: Record<string, string>;
  weakPasswords: Record<string, string[]>;
  protectChecks: number;
  protectCheckOn?: ProtectCheckOrigin;
  protectCheckExpired?: boolean;
  protectCheckResolvedElsewhere?: boolean;
  protectCheckBlocked?: Record<string, string>;
  protectCheckScript?: string;
  whatsAppEnabled: boolean;
  whatsAppQuotaExceeded: boolean;
  tickets: Record<string, FakeTicket>;
  oauth: Record<string, FakeOAuthAccount>;
  googleOneTap: Record<string, FakeOAuthAccount>;
  transfers: URLSearchParams[];
  linkedStrategy?: string;
  returnFromOAuth: () => void;
  emailLinkRedirectUrl?: string;
  openEmailLink: (clientId?: string) => string;
  expireEmailLink: () => void;
  issuedProtectChecks: number;
  reloads: number;
  proofTokens: string[];
  creations: URLSearchParams[];
  updates: URLSearchParams[];
  preparations: string[];
  existingWallets: string[];
}

export function createSignUpState(seed: FakeSignUpSeed = {}): FakeSignUpState {
  return {
    takenEmailAddresses: [],
    enterpriseDomains: [],
    enterpriseConnectionCount: 1,
    sessionTasks: null,
    weakPasswords: {},
    protectChecks: 0,
    whatsAppEnabled: true,
    whatsAppQuotaExceeded: false,
    tickets: {},
    oauth: {},
    googleOneTap: {},
    transfers: [],
    returnFromOAuth: () => {
      throw new Error('The fake FAPI has not started');
    },
    openEmailLink: () => {
      throw new Error('The fake FAPI has not started');
    },
    expireEmailLink: () => {
      throw new Error('The fake FAPI has not started');
    },
    issuedProtectChecks: 0,
    reloads: 0,
    proofTokens: [],
    creations: [],
    updates: [],
    preparations: [],
    ...seed,
    existingWallets: (seed.existingWallets ?? []).map(walletAddress),
  };
}

const ENTERPRISE_LOGO = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E";

export const PROTECT_CHECK_SCRIPT = `
export default (container, { token, setWidgetVisible }) =>
  new Promise((resolve, reject) => {
    const pass = document.createElement('button');
    pass.type = 'button';
    pass.textContent = 'I am human';
    pass.onclick = async () => {
      await setWidgetVisible?.(false);
      resolve('proof_' + token);
    };
    const fail = document.createElement('button');
    fail.type = 'button';
    fail.textContent = 'Fail the challenge';
    fail.onclick = async () => {
      await setWidgetVisible?.(false);
      reject(new Error('challenge failed'));
    };
    container.replaceChildren(pass, fail);
    void setWidgetVisible?.(true);
  });
`;

let scriptIds = 0;

const WEB3_STRATEGIES: readonly Web3Strategy[] = [
  'web3_metamask_signature',
  'web3_coinbase_wallet_signature',
  'web3_okx_wallet_signature',
  'web3_base_signature',
  'web3_solana_signature',
];
const STRATEGIES: Record<string, VerifiedField> = {
  email_code: 'email_address',
  email_link: 'email_address',
  phone_code: 'phone_number',
  ...Object.fromEntries(WEB3_STRATEGIES.map(strategy => [strategy, 'web3_wallet'])),
};
const EVM_WALLET = /^0x[a-fA-F0-9]{40}$/;
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const EMAIL_LINK_LIFETIME_MS = 600_000;
const TEXT_FIELDS = ['email_address', 'phone_number', 'username', 'first_name', 'last_name'] as const;
const createdAt = Date.UTC(2026, 0, 1);
const MAX_CODE_ATTEMPTS = 3;

function base58Length(value: string): number {
  let number = BigInt(0);
  for (const char of value) {
    number = number * BigInt(58) + BigInt(BASE58_ALPHABET.indexOf(char));
  }
  const leadingZeros = value.length - value.replace(/^1+/, '').length;
  return leadingZeros + (number === BigInt(0) ? 0 : Math.ceil(number.toString(16).length / 2));
}

function walletAddress(value: string): string {
  const trimmed = value.trim();
  return /^0x/i.test(trimmed) ? trimmed.toLowerCase() : trimmed;
}

function isWalletAddress(value: string): boolean {
  const address = walletAddress(value);
  return EVM_WALLET.test(address) || (BASE58.test(address) && base58Length(address) === 32);
}

export function web3Signature(address: string, message: string): string {
  return `signed:${walletAddress(address)}:${message}`;
}

function expectedSignature(strategy: string, address: string, message: string): string {
  const signed = web3Signature(address, message);
  return strategy === 'web3_solana_signature' ? btoa(signed) : signed;
}

function formError(code: string, message: string, paramName?: string, meta: Record<string, unknown> = {}) {
  return { code, message, long_message: message, meta: { ...(paramName ? { param_name: paramName } : {}), ...meta } };
}

function rejected(code: string, message: string, paramName?: string, status = 422, meta: Record<string, unknown> = {}) {
  return HttpResponse.json({ errors: [formError(code, message, paramName, meta)] }, { status });
}

function linkedProvider(strategy: string): string {
  return strategy === 'google_one_tap' ? 'oauth_google' : strategy;
}

function apiError(code: string, message: string): ClerkAPIErrorJSON {
  return { code, message, long_message: message, meta: {} };
}

export function signUpHandlers(
  state: {
    client: ClientJSON;
    environment: FapiEnvironment;
    signUp: FakeSignUpState;
    memberships: OrganizationMembershipJSON[];
  },
  fapiUrl: (path: string) => string,
) {
  const settings = () => state.environment.user_settings;
  const current = (id: unknown) => (state.client.sign_up?.id === id ? state.client.sign_up : undefined);
  const scriptId = (scriptIds += 1);
  const protectCheck = (expired: boolean): NonNullable<SignUpJSON['protect_check']> => {
    state.signUp.issuedProtectChecks += 1;
    return {
      status: 'pending',
      token: `ptk_${state.signUp.issuedProtectChecks}`,
      sdk_url: fapiUrl(`/protect-check/challenge.js?round=${state.signUp.issuedProtectChecks}&script=${scriptId}`),
      ...(expired ? { expires_at: 1 } : {}),
    };
  };
  const issueProtectCheck = (signUp: SignUpJSON, on: ProtectCheckOrigin = 'create'): SignUpJSON => {
    if (
      (state.signUp.protectCheckOn ?? 'create') !== on ||
      state.signUp.issuedProtectChecks >= state.signUp.protectChecks
    ) {
      return { ...signUp, protect_check: null };
    }
    return { ...signUp, protect_check: protectCheck(Boolean(state.signUp.protectCheckExpired)) };
  };
  const isExpired = (check: NonNullable<SignUpJSON['protect_check']>) =>
    check.expires_at !== undefined && check.expires_at < Date.now();
  const runProtectCheck = (signUp: SignUpJSON, on: ProtectCheckOrigin): SignUpJSON =>
    signUp.protect_check && !isExpired(signUp.protect_check) ? signUp : issueProtectCheck(signUp, on);

  const clientError = async (response: Response) => {
    const body = (await response.json()) as object;
    return HttpResponse.json({ ...body, meta: { client: state.client } }, { status: response.status });
  };

  const completed = new Map<string, SignUpJSON>();

  const store = (signUp: SignUpJSON) => {
    if (signUp.status === 'complete') {
      completed.set(signUp.id, signUp);
    }
    state.client = { ...state.client, sign_up: signUp.status === 'complete' ? null : signUp };
    return envelope(signUp, state.client);
  };

  const combinesEmailOrPhone = () => {
    const { attributes, sign_up } = settings();
    return (
      !sign_up.progressive &&
      attributes.email_address.used_for_first_factor &&
      attributes.phone_number.used_for_first_factor
    );
  };

  const requirements = (): Pick<SignUpJSON, 'required_fields' | 'optional_fields'> => {
    const { attributes, sign_up } = settings();
    const names = [
      'email_address',
      'phone_number',
      'username',
      'web3_wallet',
      'first_name',
      'last_name',
      'password',
    ] as const;
    const combined = combinesEmailOrPhone();
    const enabled = names.filter(
      name => attributes[name].enabled && !(combined && (name === 'email_address' || name === 'phone_number')),
    );
    const required: SignUpField[] = enabled.filter(name => attributes[name].required);
    if (combined) {
      required.push('email_address_or_phone_number');
    }
    const optional: SignUpField[] = enabled.filter(name => !attributes[name].required);
    for (const provider of Object.values(settings().social)) {
      if (sign_up.progressive && provider?.enabled) {
        (provider.required ? required : optional).push(provider.strategy);
      }
    }
    return {
      required_fields: sign_up.legal_consent_enabled ? [...required, 'legal_accepted'] : required,
      optional_fields: optional,
    };
  };

  const ssoIdentifiers = new Map<string, string>();
  const hasEnterpriseConnection = (emailAddress: string) =>
    state.signUp.enterpriseDomains.includes(emailAddress.split('@')[1] ?? '');

  const settle = (signUp: SignUpJSON): SignUpJSON => {
    const { attributes } = settings();
    const { required_fields, optional_fields } = requirements();
    const external = signUp.verifications?.external_account;
    const linked =
      external?.status === 'verified' ? linkedProvider(external.strategy ?? '') : state.signUp.linkedStrategy;
    const walletVerified = signUp.verifications?.web3_wallet.status === 'verified';
    const provided = (field: SignUpField) => {
      if (field === 'password') {
        return signUp.has_password || Boolean(linked) || walletVerified;
      }
      if (field === 'web3_wallet') {
        return Boolean(signUp.web3_wallet);
      }
      if (field.startsWith('oauth_')) {
        return field === linked;
      }
      if (field === 'legal_accepted') {
        return signUp.legal_accepted_at !== null;
      }
      if (field === 'email_address_or_phone_number') {
        return Boolean(signUp.email_address || signUp.phone_number);
      }
      return Boolean(signUp[field as (typeof TEXT_FIELDS)[number]]);
    };
    const identifiers: Array<SignUpIdentificationField & VerifiedField> = [
      'email_address',
      'phone_number',
      'web3_wallet',
    ];
    const unverified = identifiers.filter(
      field =>
        signUp[field] && attributes[field].verify_at_sign_up && signUp.verifications?.[field].status !== 'verified',
    );
    const identifierNames = (['email_address', 'phone_number', 'username', 'web3_wallet'] as const).filter(
      name => attributes[name].enabled,
    );
    // FAPI's pick-one rule: with every identifier optional, a sign-up needs one of them, a linked
    // provider counts as one, and every provider that can sign the user in is offered as one.
    const signInProviders = Object.values(settings().social)
      .filter(provider => provider?.enabled && provider.authenticatable && !provider.required)
      .map(provider => provider!.strategy);
    const anyIdentifierMissing =
      settings().sign_up.progressive &&
      identifierNames.every(name => !attributes[name].required) &&
      !identifierNames.some(name => provided(name)) &&
      !linked;
    const ssoFields: SignUpField[] = ssoIdentifiers.has(signUp.id) ? ['enterprise_sso', 'saml' as SignUpField] : [];
    const missingFields: SignUpField[] = [
      ...required_fields.filter(field => !provided(field)),
      ...(anyIdentifierMissing ? [...identifierNames, ...signInProviders] : []),
      ...(linked === 'enterprise_sso' ? [] : ssoFields),
      ...(signUp.protect_check ? (['protect_check'] as const) : []),
    ];
    const settled: SignUpJSON = {
      ...signUp,
      required_fields: [...required_fields, ...ssoFields],
      optional_fields,
      missing_fields: missingFields,
      unverified_fields: unverified,
    };
    if (missingFields.length > 0 || unverified.length > 0) {
      return { ...settled, status: 'missing_requirements' };
    }
    const number = state.client.sessions.length + 1;
    const user = fapiUser({
      id: `user_signed_up_${number}`,
      organization_memberships: state.memberships.filter(
        item => item.public_user_data?.user_id === `user_signed_up_${number}`,
      ),
      first_name: signUp.first_name,
      last_name: signUp.last_name,
      username: signUp.username,
      email_addresses: signUp.email_address
        ? [
            fapiEmailAddress({
              id: `email_signed_up_${number}`,
              email_address: signUp.email_address,
              verification: fapiVerification('email_code', { status: 'verified' }),
            }),
          ]
        : [],
      phone_numbers: signUp.phone_number
        ? [fapiPhoneNumber({ id: `phone_signed_up_${number}`, phone_number: signUp.phone_number })]
        : [],
      web3_wallets: signUp.web3_wallet
        ? [
            fapiWeb3Wallet({
              id: `web3_wallet_signed_up_${number}`,
              web3_wallet: signUp.web3_wallet,
              verification: fapiVerification(signUp.verifications?.web3_wallet.strategy ?? '', {
                object: 'verification_web3',
                status: 'verified',
              }),
            }),
          ]
        : [],
    });
    const tasks = state.signUp.sessionTasks;
    const session = fapiSession({
      id: `sess_signed_up_${number}`,
      user,
      ...(tasks?.length ? { status: 'pending' as const, tasks } : {}),
    });
    state.client = {
      ...state.client,
      sessions: [...state.client.sessions, session],
      last_active_session_id: session.id,
    };
    if (signUp.email_address) {
      state.signUp.takenEmailAddresses = [...state.signUp.takenEmailAddresses, signUp.email_address];
    }
    if (signUp.web3_wallet) {
      state.signUp.existingWallets = [...state.signUp.existingWallets, signUp.web3_wallet];
    }
    return { ...settled, status: 'complete', created_session_id: session.id, created_user_id: user.id };
  };

  const startOAuth = (signUp: SignUpJSON, body: URLSearchParams): SignUpJSON | ReturnType<typeof rejected> => {
    const strategy = body.get('strategy') ?? '';
    const provider = settings().social[strategy as keyof FapiEnvironment['user_settings']['social']];
    if (!provider?.enabled || !provider.authenticatable) {
      return rejected('form_param_value_invalid', 'strategy does not match one of the allowed values.', 'strategy');
    }
    if (!body.get('redirect_url')) {
      return rejected('form_conditional_param_missing', 'redirect_url must be included.', 'redirect_url');
    }
    return {
      ...signUp,
      verifications: {
        ...signUp.verifications,
        external_account: {
          ...fapiUnpreparedVerification(),
          ...fapiVerification(strategy),
          next_action: '',
          supported_strategies: [strategy],
          external_verification_redirect_url: `https://oauth.example/authorize?strategy=${strategy}`,
        },
      },
    };
  };

  const enterpriseConnections = (): SignUpEnterpriseConnectionJSON[] =>
    Array.from({ length: state.signUp.enterpriseConnectionCount }, (_, index) => ({
      object: 'enterprise_connection',
      id: `entc_${index + 1}`,
      name: `Acme SSO ${index + 1}`,
      provider: 'saml_okta',
      logo_public_url: index === 0 ? ENTERPRISE_LOGO : null,
    }));

  const startEnterpriseSso = (signUp: SignUpJSON, body: URLSearchParams): SignUpJSON | ReturnType<typeof rejected> => {
    if (!ssoIdentifiers.has(signUp.id)) {
      return rejected('form_param_value_invalid', 'strategy does not match one of the allowed values.', 'strategy');
    }
    const connectionId = body.get('enterprise_connection_id') ?? undefined;
    const rejection = state.signUp.enterpriseSsoRejected;
    if (rejection && rejection.connectionId === connectionId) {
      return rejected(rejection.code, rejection.message);
    }
    if (connectionId && !enterpriseConnections().some(connection => connection.id === connectionId)) {
      return rejected(
        'form_param_value_invalid',
        'enterprise_connection_id does not match one of the allowed values.',
        'enterprise_connection_id',
      );
    }
    if (state.signUp.enterpriseConnectionCount > 1 && !connectionId) {
      return rejected(
        'enterprise_connection_id_is_required_with_multiple_connections',
        'An enterprise connection ID is required when the domain has several connections.',
        'enterprise_connection_id',
      );
    }
    if (!body.get('redirect_url')) {
      return rejected('form_conditional_param_missing', 'redirect_url must be included.', 'redirect_url');
    }
    return {
      ...signUp,
      verifications: {
        ...signUp.verifications,
        external_account: {
          ...fapiUnpreparedVerification(),
          ...fapiVerification('enterprise_sso'),
          next_action: '',
          supported_strategies: ['enterprise_sso'],
          external_verification_redirect_url: `https://idp.example/sso?strategy=enterprise_sso${connectionId ? `&connection=${connectionId}` : ''}`,
        },
      },
    };
  };

  const startExternal = (signUp: SignUpJSON, body: URLSearchParams) => {
    const strategy = body.get('strategy');
    if (strategy === 'enterprise_sso') {
      return startEnterpriseSso(signUp, body);
    }
    return strategy?.startsWith('oauth_') ? startOAuth(signUp, body) : signUp;
  };

  state.signUp.returnFromOAuth = () => {
    const signUp = state.client.sign_up;
    const external = signUp?.verifications?.external_account;
    const account = external?.strategy ? state.signUp.oauth[external.strategy] : undefined;
    if (!signUp?.verifications || !external || !account) {
      throw new Error('No OAuth sign-up to return from');
    }
    const withExternal = (changes: Partial<SignUpVerificationJSON>): SignUpJSON => ({
      ...signUp,
      verifications: { ...signUp.verifications, external_account: { ...external, ...changes } },
    });
    if ('error' in account) {
      store(
        withExternal({
          status: 'unverified',
          error: { ...apiError(account.error.code, account.error.message), meta: account.error.meta ?? {} },
        }),
      );
      return;
    }
    if ('signedInSession' in account) {
      store(
        withExternal({
          status: 'unverified',
          error: {
            ...apiError('identifier_already_signed_in', "You're already signed in."),
            meta: { session_id: account.signedInSession },
          },
        }),
      );
      return;
    }
    if ('existingUser' in account) {
      store(
        withExternal({
          status: 'transferable',
          error: apiError('external_account_exists', 'This account already exists. Sign in instead.'),
        }),
      );
      return;
    }
    const linked = withExternal({ status: 'verified' });
    state.signUp.linkedStrategy = external.strategy ?? undefined;
    const returned = settle(
      runProtectCheck(
        {
          ...linked,
          email_address: signUp.email_address ?? account.emailAddress,
          first_name: signUp.first_name ?? account.firstName ?? null,
          last_name: signUp.last_name ?? account.lastName ?? null,
          verifications: {
            ...linked.verifications,
            email_address:
              signUp.email_address && external.strategy !== 'enterprise_sso'
                ? linked.verifications.email_address
                : account.emailVerified === false
                  ? fapiUnpreparedVerification()
                  : {
                      ...fapiUnpreparedVerification(),
                      ...fapiVerification(`from_${external.strategy}`, { status: 'verified' }),
                      next_action: '',
                    },
          },
        },
        'oauth_callback',
      ),
    );
    store(returned);
  };

  const apply = (signUp: SignUpJSON, sent: URLSearchParams) => {
    const { attributes, password_settings } = settings();
    const errors: ReturnType<typeof formError>[] = [];
    let next = signUp;
    const body = new URLSearchParams(sent);
    const sentEmail = body.get('email_address');
    if (sentEmail !== null && attributes.email_address.enabled && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(sentEmail)) {
      return rejected('form_param_format_invalid', 'email_address must be a valid email address.', 'email_address');
    }
    const ssoIdentifier =
      sentEmail && attributes.email_address.enabled && hasEnterpriseConnection(sentEmail) ? sentEmail : undefined;
    if (ssoIdentifier) {
      body.delete('email_address');
    }
    for (const field of TEXT_FIELDS) {
      const value = body.get(field);
      if (value === null) {
        continue;
      }
      if (!attributes[field].enabled) {
        return rejected('form_param_unknown', `${field} is not a valid parameter for this request.`, field);
      }
      next = { ...next, [field]: value || null };
    }
    const email = body.get('email_address');
    if (email !== null && state.signUp.takenEmailAddresses.includes(email)) {
      errors.push(
        formError('form_identifier_exists', 'That email address is taken. Please try another.', 'email_address'),
      );
    }
    const wallet = body.get('web3_wallet');
    if (wallet !== null) {
      if (!attributes.web3_wallet.enabled) {
        return rejected('form_param_unknown', 'web3_wallet is not a valid parameter for this request.', 'web3_wallet');
      }
      if (!isWalletAddress(wallet)) {
        return rejected('form_param_format_invalid', 'Web3 wallet must be a valid web3 wallet address.', 'web3_wallet');
      }
      if (state.signUp.existingWallets.includes(walletAddress(wallet))) {
        errors.push(
          formError('form_identifier_exists', 'That web3 wallet is taken. Please try another.', 'web3_wallet'),
        );
      }
      next = { ...next, web3_wallet: walletAddress(wallet) };
    }
    for (const field of ['email_address', 'phone_number', 'web3_wallet'] as const) {
      if (body.get(field) && next.verifications) {
        next = {
          ...next,
          verifications: { ...next.verifications, [field]: fapiUnpreparedVerification() },
        };
      }
    }
    const password = body.get('password');
    if (password !== null) {
      if (!attributes.password.enabled) {
        return rejected('form_param_unknown', 'password is not a valid parameter for this request.', 'password');
      }
      const suggestions = state.signUp.weakPasswords[password];
      if (password.length < password_settings.min_length) {
        errors.push(
          formError(
            'form_password_length_too_short',
            `Passwords must be ${password_settings.min_length} characters or more.`,
            'password',
          ),
        );
      } else if (suggestions) {
        errors.push(
          formError('form_password_not_strong_enough', 'Given password is not strong enough.', 'password', {
            zxcvbn: { suggestions: suggestions.map(code => ({ code, message: code })) },
          }),
        );
      }
      next = { ...next, has_password: true };
    }
    if (body.get('legal_accepted') === 'true') {
      next = { ...next, legal_accepted_at: createdAt };
    }
    const metadata = body.get('unsafe_metadata');
    if (metadata !== null) {
      next = { ...next, unsafe_metadata: JSON.parse(metadata) as SignUpJSON['unsafe_metadata'] };
    }
    if (errors.length > 0) {
      return HttpResponse.json({ errors }, { status: 422 });
    }
    if (ssoIdentifier) {
      ssoIdentifiers.set(signUp.id, ssoIdentifier);
    }
    return next;
  };

  const prepare = (signUp: SignUpJSON, body: URLSearchParams): SignUpJSON | ReturnType<typeof rejected> => {
    const strategy = body.get('strategy') ?? '';
    const channel = body.get('channel');
    const field = STRATEGIES[strategy];
    const attribute = field ? settings().attributes[field] : undefined;
    if (!field || !attribute?.verifications.some(supported => supported === strategy)) {
      return rejected('form_param_value_invalid', `${strategy} does not match one of the allowed values.`, 'strategy');
    }
    if (!signUp[field]) {
      return rejected('form_param_missing', `${field} must be set before it can be verified.`, field);
    }
    if (signUp.verifications?.[field].status === 'verified') {
      return rejected('verification_already_verified', 'This verification has already been verified.', undefined, 400);
    }
    const isLink = strategy === 'email_link';
    const isWeb3 = field === 'web3_wallet';
    const redirectUrl = body.get('redirect_url');
    if (isLink && !redirectUrl) {
      return rejected('form_conditional_param_missing', 'redirect_url must be included.', 'redirect_url');
    }
    const isPhone = field === 'phone_number';
    if (isPhone && channel && channel !== 'sms' && channel !== 'whatsapp') {
      return rejected('form_param_value_invalid', `${channel} does not match one of the allowed values.`, 'channel');
    }
    if (isPhone && channel === 'whatsapp' && !state.signUp.whatsAppEnabled) {
      return rejected(
        'whatsapp_channel_not_enabled',
        "The 'whatsapp' channel is not available for this instance.",
        'channel',
      );
    }
    const sentOver = channel === 'whatsapp' && state.signUp.whatsAppQuotaExceeded ? 'sms' : (channel ?? 'sms');
    state.signUp.preparations.push(isPhone && channel ? `${strategy}:${channel}` : strategy);
    const pending = signUp.verifications[field];
    const linkStillOut = pending.strategy === 'email_link' && pending.status === 'unverified';
    if (isLink && redirectUrl) {
      state.signUp.emailLinkRedirectUrl = redirectUrl;
    }
    const nonce = `nonce_${state.signUp.preparations.length}`;
    const challenge: Partial<ReturnType<typeof fapiVerification>> = isWeb3
      ? { object: 'verification_web3', nonce, message: `Sign in as ${signUp.web3_wallet}\nNonce: ${nonce}` }
      : {};
    return {
      ...signUp,
      verifications: {
        ...signUp.verifications,
        [field]: {
          ...pending,
          ...fapiVerification(
            strategy,
            isLink
              ? {
                  object: 'verification_email_link',
                  expire_at: linkStillOut ? pending.expire_at : Date.now() + EMAIL_LINK_LIFETIME_MS,
                }
              : challenge,
          ),
          next_action: 'needs_attempt',
          supported_strategies: [strategy],
          channel: isPhone ? (sentOver as PhoneCodeChannel) : undefined,
        },
      },
    };
  };

  const emailLink = () => {
    const signUp = state.client.sign_up;
    const pending = signUp?.verifications?.email_address;
    const redirectUrl = state.signUp.emailLinkRedirectUrl;
    if (!signUp?.verifications || pending?.strategy !== 'email_link' || !redirectUrl) {
      throw new Error('No email link has been sent');
    }
    return { signUp, verifications: signUp.verifications, pending, landing: new URL(redirectUrl) };
  };

  state.signUp.openEmailLink = (clientId = state.client.id) => {
    const { signUp, verifications, pending, landing } = emailLink();
    if (pending.status === 'expired') {
      landing.searchParams.append('__clerk_status', 'expired');
      return landing.toString();
    }
    if (pending.status !== 'unverified') {
      throw new Error('The email link has already been opened');
    }
    const verified = settle({
      ...signUp,
      verifications: {
        ...verifications,
        email_address: { ...pending, status: 'verified', next_action: '', verified_at_client: clientId },
      },
    });
    store(verified);
    landing.searchParams.append('__clerk_status', 'verified');
    if (verified.created_session_id) {
      landing.searchParams.append('__clerk_created_session', verified.created_session_id);
    }
    return landing.toString();
  };

  state.signUp.expireEmailLink = () => {
    const { signUp, verifications, pending } = emailLink();
    store({
      ...signUp,
      verifications: {
        ...verifications,
        email_address: { ...pending, status: 'expired', next_action: 'needs_prepare' },
      },
    });
  };

  if (state.client.sign_up) {
    const seeded = state.client.sign_up;
    const enteredEmail = seeded.email_address;
    const needsSso = enteredEmail !== null && hasEnterpriseConnection(enteredEmail);
    if (needsSso) {
      ssoIdentifiers.set(seeded.id, enteredEmail);
    }
    state.client = { ...state.client, sign_up: settle(needsSso ? { ...seeded, email_address: null } : seeded) };
  }

  const walletSignIns = { started: 0 };
  const EXISTING_WALLET_ID = 'web3_wallet_existing';
  const web3Factor = (strategy: Web3Strategy) =>
    ({ strategy, web3_wallet_id: EXISTING_WALLET_ID }) as unknown as SignInFirstFactorJSON;

  const startWalletSignIn = (identifier: string) => {
    const strategies = WEB3_STRATEGIES.filter(strategy =>
      settings().attributes.web3_wallet.first_factors.includes(strategy),
    );
    if (!isWalletAddress(identifier) || strategies.length === 0) {
      return rejected('form_param_missing', 'Only transfers and web3 wallet sign-ins are supported by the fake FAPI.');
    }
    const address = walletAddress(identifier);
    if (!state.signUp.existingWallets.includes(address)) {
      return clientError(rejected('form_identifier_not_found', "Couldn't find your account.", 'identifier'));
    }
    walletSignIns.started += 1;
    const signIn = fapiSignIn({
      id: `sia_wallet_${walletSignIns.started}`,
      identifier: address,
      supported_first_factors: strategies.map(web3Factor),
    });
    state.client = { ...state.client, sign_in: signIn };
    return envelope(signIn, state.client);
  };

  const currentSignIn = (id: unknown) => (state.client.sign_in?.id === id ? state.client.sign_in : undefined);
  const signInExisting = ({ emailAddress, signInStatus = 'complete' }: FakeExistingUser, id: string) => {
    let createdSessionId: string | null = null;
    if (signInStatus === 'complete') {
      const tasks = state.signUp.sessionTasks;
      const session = fapiSession({
        ...(tasks?.length ? { status: 'pending' as const, tasks } : {}),
        id: `sess_${id}`,
        user: fapiUser({
          id: 'user_existing',
          email_addresses: [fapiEmailAddress({ id: 'email_existing', email_address: emailAddress })],
        }),
      });
      state.client = { ...state.client, sessions: [...state.client.sessions, session] };
      createdSessionId = session.id;
    }
    const signIn = {
      object: 'sign_in',
      id: `sia_${id}`,
      status: signInStatus,
      supported_identifiers: [],
      identifier: emailAddress,
      user_data: { first_name: null, last_name: null, image_url: '', has_image: false },
      supported_first_factors:
        signInStatus === 'needs_first_factor'
          ? [{ strategy: 'email_code', safe_identifier: emailAddress, email_address_id: 'email_existing' }]
          : [],
      supported_second_factors: signInStatus === 'needs_second_factor' ? [{ strategy: 'totp' }] : [],
      first_factor_verification: null,
      second_factor_verification: null,
      created_session_id: createdSessionId,
      timezone: null,
    } as unknown as SignInJSON;
    state.client = { ...state.client, sign_up: null, sign_in: signInStatus === 'complete' ? null : signIn };
    return envelope(signIn, state.client);
  };

  const invalidOneTapToken = () =>
    rejected('google_one_tap_token_invalid', 'The Google One Tap token is invalid.', undefined, 400);

  const oneTapAccount = (body: URLSearchParams) => state.signUp.googleOneTap[body.get('token') ?? ''];

  const signInWithGoogleOneTap = (body: URLSearchParams) => {
    const account = oneTapAccount(body);
    if (!account || 'signedInSession' in account) {
      return invalidOneTapToken();
    }
    if ('error' in account) {
      return rejected(account.error.code, account.error.message, undefined, 400, account.error.meta);
    }
    if (!('existingUser' in account)) {
      return rejected('external_account_not_found', 'The External Account was not found.', undefined, 404);
    }
    return signInExisting(account.existingUser, `one_tap_${state.client.sessions.length + 1}`);
  };

  const signUpWithGoogleOneTap = (body: URLSearchParams) => {
    const account = oneTapAccount(body);
    if (!account || 'signedInSession' in account || 'error' in account) {
      return invalidOneTapToken();
    }
    if ('existingUser' in account) {
      return rejected('external_account_exists', 'This account already exists.', undefined, 400);
    }
    const blank = fapiSignUp({ id: `sua_${state.signUp.creations.length}` });
    const verified = (strategy: string) => ({
      ...fapiUnpreparedVerification(),
      ...fapiVerification(strategy, { status: 'verified' }),
      next_action: '',
    });
    const signUp: SignUpJSON = {
      ...blank,
      email_address: account.emailAddress,
      first_name: account.firstName ?? null,
      last_name: account.lastName ?? null,
      legal_accepted_at: body.get('legal_accepted') === 'true' ? createdAt : null,
      verifications: {
        ...blank.verifications,
        email_address:
          account.emailVerified === false ? blank.verifications.email_address : verified('from_oauth_google'),
        external_account: verified('google_one_tap'),
      },
    };
    return store(settle(issueProtectCheck(signUp)));
  };

  return [
    http.post(fapiUrl('/v1/client/sign_ins'), async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      if (body.get('strategy') === 'google_one_tap') {
        return signInWithGoogleOneTap(body);
      }
      const identifier = body.get('identifier');
      if (identifier !== null && body.get('transfer') !== 'true') {
        return startWalletSignIn(identifier);
      }
      const external = state.client.sign_up?.verifications?.external_account;
      const account = external?.strategy ? state.signUp.oauth[external.strategy] : undefined;
      if (
        body.get('transfer') !== 'true' ||
        external?.status !== 'transferable' ||
        !account ||
        !('existingUser' in account)
      ) {
        return rejected('form_param_missing', 'Only sign-up transfers are supported by the fake FAPI.');
      }
      state.signUp.transfers.push(body);
      return signInExisting(account.existingUser, `transfer_${state.signUp.transfers.length}`);
    }),
    http.post(fapiUrl('/v1/client/sign_ins/:id/prepare_first_factor'), async ({ params, request }) => {
      const signIn = currentSignIn(params.id);
      if (!signIn) {
        return missing();
      }
      const body = new URLSearchParams(await request.text());
      const strategy = body.get('strategy') ?? '';
      const factor = signIn.supported_first_factors?.find(supported => supported.strategy === strategy);
      if (!factor || body.get('web3_wallet_id') !== EXISTING_WALLET_ID) {
        return rejected(
          'form_param_value_invalid',
          `${strategy} does not match one of the allowed values.`,
          'strategy',
        );
      }
      const nonce = `nonce_sign_in_${walletSignIns.started}`;
      const prepared: SignInJSON = {
        ...signIn,
        first_factor_verification: fapiVerification(strategy, {
          object: 'verification_web3',
          nonce,
          message: `Sign in as ${signIn.identifier}\nNonce: ${nonce}`,
        }),
      };
      state.client = { ...state.client, sign_in: prepared };
      return envelope(prepared, state.client);
    }),
    http.post(fapiUrl('/v1/client/sign_ins/:id/attempt_first_factor'), async ({ params, request }) => {
      const signIn = currentSignIn(params.id);
      const verification = signIn?.first_factor_verification;
      if (!signIn || !verification) {
        return missing();
      }
      const body = new URLSearchParams(await request.text());
      const strategy = body.get('strategy') ?? '';
      if (strategy !== verification.strategy) {
        return rejected('verification_missing', 'This verification has not been prepared.', undefined, 400);
      }
      if (body.get('signature') !== expectedSignature(strategy, signIn.identifier, verification.message ?? '')) {
        return rejected('form_incorrect_signature', 'Incorrect signature');
      }
      const tasks = state.signUp.sessionTasks;
      const session = fapiSession({
        ...(tasks?.length ? { status: 'pending' as const, tasks } : {}),
        id: `sess_wallet_${walletSignIns.started}`,
        user: fapiUser({
          id: 'user_wallet',
          web3_wallets: [fapiWeb3Wallet({ id: EXISTING_WALLET_ID, web3_wallet: signIn.identifier })],
        }),
      });
      const { nonce: _nonce, message: _message, ...attempted } = verification;
      const complete: SignInJSON = {
        ...signIn,
        status: 'complete',
        first_factor_verification: { ...attempted, status: 'verified' },
        created_session_id: session.id,
      };
      state.client = { ...state.client, sessions: [...state.client.sessions, session], sign_in: null };
      return envelope(complete, state.client);
    }),
    http.post(fapiUrl('/v1/client/sign_ups'), async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      state.signUp.creations.push(body);
      state.signUp.linkedStrategy = undefined;
      const mode = settings().sign_up.mode;
      if (mode !== 'public' && body.get('strategy') !== 'ticket') {
        return mode === 'waitlist'
          ? rejected(
              'sign_up_restricted_waitlist',
              'Sign-ups are currently unavailable. Join the waitlist, and you will be notified when access becomes available.',
              undefined,
              403,
            )
          : rejected('sign_up_mode_restricted', 'Sign ups are currently disabled.', undefined, 403);
      }
      if (state.signUp.blocked) {
        return rejected('action_blocked', 'This request was blocked.', undefined, 403, state.signUp.blocked);
      }
      if (body.get('strategy') === 'google_one_tap') {
        return signUpWithGoogleOneTap(body);
      }
      const blank = fapiSignUp({ id: `sua_${state.signUp.creations.length}` });
      let start = blank;
      if (body.get('strategy') === 'ticket') {
        const invitation = state.signUp.tickets[body.get('ticket') ?? ''];
        if (!invitation) {
          return rejected(
            'ticket_invalid_code',
            "This ticket is invalid. Make sure you're using a valid ticket generated by Clerk.",
            undefined,
            400,
          );
        }
        if (invitation === 'expired') {
          return rejected('ticket_expired_code', 'This ticket has expired and cannot be used anymore.', undefined, 400);
        }
        if (hasEnterpriseConnection(invitation.emailAddress)) {
          ssoIdentifiers.set(blank.id, invitation.emailAddress);
        } else {
          start = {
            ...blank,
            email_address: invitation.emailAddress,
            verifications: {
              ...blank.verifications,
              email_address: {
                ...blank.verifications.email_address,
                ...fapiVerification('ticket', { status: 'verified' }),
                next_action: '',
              },
            },
          };
        }
      }
      if (body.get('strategy')?.startsWith('oauth_')) {
        const started = startOAuth(start, body);
        if (started instanceof HttpResponse) {
          return started;
        }
        start = started;
      }
      const applied = apply(start, body);
      if (applied instanceof HttpResponse) {
        return applied;
      }
      const created = issueProtectCheck(
        body.get('strategy') === 'ticket'
          ? { ...applied, email_address: start.email_address, verifications: start.verifications }
          : applied,
      );
      const prepared = body.get('strategy') === 'phone_code' ? prepare(created, body) : created;
      if (prepared instanceof HttpResponse) {
        store(settle(created));
        return clientError(prepared);
      }
      return store(settle(prepared));
    }),
    http.get(fapiUrl('/protect-check/challenge.js'), () =>
      HttpResponse.text(state.signUp.protectCheckScript ?? PROTECT_CHECK_SCRIPT, {
        headers: { 'Content-Type': 'text/javascript', 'Access-Control-Allow-Origin': '*' },
      }),
    ),
    http.post(fapiUrl('/v1/client/sign_ups/:id/protect_check'), async ({ params, request }) => {
      if (new URL(request.url).searchParams.get('_method') !== 'PATCH') {
        return undefined;
      }
      const signUp = current(params.id);
      if (!signUp) {
        return missing();
      }
      const proofToken = new URLSearchParams(await request.text()).get('proof_token');
      if (!proofToken) {
        return rejected('form_param_missing', 'proof_token must be included.', 'proof_token');
      }
      if (state.signUp.protectCheckBlocked) {
        return rejected(
          'action_blocked',
          'This request was blocked.',
          undefined,
          403,
          state.signUp.protectCheckBlocked,
        );
      }
      if (state.signUp.protectCheckResolvedElsewhere || !signUp.protect_check) {
        store(settle({ ...signUp, protect_check: null }));
        return clientError(missing());
      }
      state.signUp.proofTokens.push(proofToken);
      if (proofToken !== `proof_${signUp.protect_check.token}`) {
        return store(settle({ ...signUp, protect_check: protectCheck(false) }));
      }
      return store(settle(issueProtectCheck({ ...signUp, protect_check: null }, state.signUp.protectCheckOn)));
    }),
    http.get(fapiUrl('/v1/client/sign_ups/:id/enterprise_connections'), ({ params }) => {
      if (!current(params.id)) {
        return missing();
      }
      if (state.signUp.enterpriseConnectionListing === 'feature_not_enabled') {
        return rejected('feature_not_enabled', 'This feature is not enabled on this instance.', undefined, 403);
      }
      return envelope(
        state.signUp.enterpriseConnectionListing === 'empty' ? [] : enterpriseConnections(),
        state.client,
      );
    }),
    http.get(fapiUrl('/v1/client/sign_ups/:id'), ({ params }) => {
      const signUp = current(params.id) ?? completed.get(String(params.id));
      if (!signUp) {
        return missing();
      }
      state.signUp.reloads += 1;
      return envelope(signUp, state.client);
    }),
    http.post(fapiUrl('/v1/client/sign_ups/:id'), async ({ params, request }) => {
      if (new URL(request.url).searchParams.get('_method') !== 'PATCH') {
        return undefined;
      }
      const signUp = current(params.id);
      if (!signUp) {
        return missing();
      }
      const body = new URLSearchParams(await request.text());
      state.signUp.updates.push(body);
      const started = startExternal(signUp, body);
      if (started instanceof HttpResponse) {
        return started;
      }
      const applied = apply(started, body);
      if (applied instanceof HttpResponse) {
        return applied;
      }
      return store(settle(runProtectCheck(applied, 'update')));
    }),
    http.post(fapiUrl('/v1/client/sign_ups/:id/prepare_verification'), async ({ params, request }) => {
      const signUp = current(params.id);
      if (!signUp?.verifications) {
        return missing();
      }
      const prepared = prepare(signUp, new URLSearchParams(await request.text()));
      return prepared instanceof HttpResponse ? prepared : store(prepared);
    }),
    http.post(fapiUrl('/v1/client/sign_ups/:id/attempt_verification'), async ({ params, request }) => {
      const signUp = current(params.id);
      if (!signUp?.verifications) {
        return missing();
      }
      const body = new URLSearchParams(await request.text());
      const strategy = body.get('strategy') ?? '';
      const code = body.get('code') ?? '';
      const field = strategy === 'email_link' ? undefined : STRATEGIES[strategy];
      if (!field) {
        return rejected(
          'form_param_value_invalid',
          `${strategy} does not match one of the allowed values.`,
          'strategy',
        );
      }
      const pending = signUp.verifications[field];
      if (pending.strategy === strategy && pending.status === 'failed') {
        return rejected(
          'verification_failed',
          'Too many failed attempts. You have to try again with the same or another method.',
          undefined,
          400,
        );
      }
      if (pending.strategy !== strategy || pending.next_action !== 'needs_attempt') {
        return rejected(
          'verification_missing',
          'This verification has not been prepared. Request a code first.',
          undefined,
          400,
        );
      }
      const isWeb3 = field === 'web3_wallet';
      const accepted = isWeb3
        ? body.get('signature') === expectedSignature(strategy, signUp.web3_wallet ?? '', pending.message ?? '')
        : code === VERIFICATION_CODE;
      if (!accepted) {
        const attempts = (pending.attempts ?? 0) + 1;
        const spent =
          attempts >= MAX_CODE_ATTEMPTS ? ({ status: 'failed', next_action: 'needs_prepare' } as const) : {};
        store({
          ...signUp,
          verifications: { ...signUp.verifications, [field]: { ...pending, attempts, ...spent } },
        });
        return clientError(
          isWeb3
            ? rejected('form_incorrect_signature', 'Incorrect signature')
            : rejected('form_code_incorrect', 'Incorrect code', 'code'),
        );
      }
      const { nonce: _nonce, message: _message, ...attempted } = pending;
      return store(
        settle(
          runProtectCheck(
            {
              ...signUp,
              verifications: {
                ...signUp.verifications,
                [field]: { ...attempted, status: 'verified', next_action: '', attempts: (pending.attempts ?? 0) + 1 },
              },
            },
            'attemptVerification',
          ),
        ),
      );
    }),
  ];
}
