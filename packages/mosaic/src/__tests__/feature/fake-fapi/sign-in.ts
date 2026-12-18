import type {
  ClerkAPIErrorJSON,
  ClientJSON,
  SessionJSON,
  SignInFirstFactorJSON,
  SignInJSON,
  SignInSecondFactorJSON,
  UserJSON,
  VerificationJSON,
} from '@clerk/shared/types';
import { http, HttpResponse } from 'msw';

import type { FapiEnvironment } from '../fapi';
import { fapiEmailAddress, fapiSession, fapiSignIn, fapiSignUp, fapiUser, fapiVerification } from '../fapi';
import { envelope, missing, VERIFICATION_CODE } from './shared';

export type FakeSignInFirstFactor =
  | 'password'
  | 'passkey'
  | 'email_code'
  | 'email_link'
  | 'phone_code'
  | 'reset_password_email_code'
  | 'reset_password_phone_code'
  | 'oauth_google';

export type FakeSignInSecondFactor = 'totp' | 'backup_code' | 'phone_code' | 'email_code' | 'email_link' | 'passkey';

/** The backup code `attempt_second_factor` accepts. */
export const BACKUP_CODE = 'backup-code-1';

export interface FakeSignInUser {
  password?: string;
  /** What `supported_first_factors` lists for this user. Default `['password']`. */
  firstFactors?: readonly FakeSignInFirstFactor[];
  /**
   * A user with a second factor gets `needs_second_factor` for the right first factor instead of a session. FAPI lists
   * them in the order given here.
   */
  secondFactors?: readonly FakeSignInSecondFactor[];
  /**
   * Set for a browser Clerk has not seen. The right first factor answers with `client_trust_state: 'new'` and this
   * status, listing `secondFactors`. Unless the user `hasTwoFactor`, FAPI's `ClientTrustIdentifications` picks the
   * channels: the email code goes to the address typed, or to the first address for a username, and there is no SMS
   * code.
   */
  newDevice?: 'needs_client_trust' | 'needs_second_factor';
  /** The user turned on two-step verification, so a new device gets the user's own second factors as listed. */
  hasTwoFactor?: boolean;
  /**
   * The instance's `client_trust_all_channels` flag. The new-device check then also offers the first email address and
   * the phone number.
   */
  clientTrustAllChannels?: boolean;
  /** Email addresses for `email_code` and `email_link` factors. Defaults to the identifier. */
  emails?: readonly string[];
  /** The number the `phone_code` factor sends to. Default `+15555550100`. A second factor lists it masked. */
  phoneNumber?: string;
  /** Set when FAPI refuses the right password: found in a breach, or marked compromised. */
  passwordRejection?: 'pwned' | 'compromised';
  /** Set for a user whose right password answers `needs_new_password`, as FAPI does for old user rows only. */
  requiresNewPassword?: boolean;
}

/**
 * What a provider answers for the sign-in its button started: a seeded user, by identifier, who signs in or still owes
 * a first factor, or the second factor or new password the user is seeded with, an account Clerk does not have yet, a
 * session this client already holds, or a failure.
 */
export type FakeSignInOAuthAccount =
  | {
      identifier: string;
      needsFirstFactor?: boolean;
      /**
       * FAPI completes the sign-in before the return page loads, as it does on the real return: the client comes back
       * with the session as its last active one, no sign-in, and the provider as its last strategy.
       */
      completesBeforeReturn?: boolean;
    }
  | { newUser: { emailAddress: string; missingFields?: readonly string[] } }
  | { signedInSession: string }
  | { error: { code: string; message: string; meta?: ClerkAPIErrorJSON['meta'] } };

export interface FakeSignInSeed {
  /** Users by the identifier typed on start, an email address or a username. */
  users?: Record<string, FakeSignInUser>;
  /** What each provider answers, by strategy. */
  oauth?: Record<string, FakeSignInOAuthAccount>;
  /** FAPI answers an OAuth start with a sign-in that has no provider URL to leave for, a malformed answer. */
  oauthStartsWithoutHandOff?: boolean;
  /** The tasks every session a sign-in creates is pending on. */
  sessionTasks?: SessionJSON['tasks'];
}

export interface FakeSignInState {
  users: Record<string, FakeSignInUser>;
  /** Every `POST /v1/client/sign_ins` body this family answered. */
  creations: URLSearchParams[];
  attempts: Array<{ signInId: string; strategy: string }>;
  /** Every code `prepare_first_factor` sent, with the id of the email address or phone number it went to. */
  preparations: Array<{ signInId: string; strategy: string; identificationId: string }>;
  secondFactorAttempts: Array<{ signInId: string; strategy: string }>;
  /** Every code `prepare_second_factor` sent, with the id of the email address or phone number it went to. */
  secondFactorPreparations: Array<{ signInId: string; strategy: string; identificationId: string }>;
  /** Every `reset_password` body this family answered, with the sign-in it was sent to. */
  passwordResets: Array<{ signInId: string; password: string; signOutOfOtherSessions: string | null }>;
  oauth: Record<string, FakeSignInOAuthAccount>;
  oauthStartsWithoutHandOff: boolean;
  sessionTasks: SessionJSON['tasks'];
  /** Every `POST /v1/client/sign_ups` body that transferred a provider's new account to a sign-up. */
  transfers: URLSearchParams[];
  /** Plays the provider sending the browser back: the sign-in on the client becomes what the provider's account leads to. */
  returnFromOAuth: () => void;
}

export function createSignInState(seed: FakeSignInSeed = {}): FakeSignInState {
  return {
    users: seed.users ?? {},
    creations: [],
    attempts: [],
    preparations: [],
    secondFactorAttempts: [],
    secondFactorPreparations: [],
    passwordResets: [],
    oauth: seed.oauth ?? {},
    oauthStartsWithoutHandOff: seed.oauthStartsWithoutHandOff ?? false,
    sessionTasks: seed.sessionTasks ?? null,
    transfers: [],
    returnFromOAuth: () => {
      throw new Error('The fake FAPI has not started');
    },
  };
}

const ID_PREFIX = 'sia_identifier_';
const EMAIL_ID = 'idn_sign_in_email';
const PHONE_ID = 'idn_sign_in_phone';

const CODE_PARAM: Partial<Record<string, 'email_address_id' | 'phone_number_id'>> = {
  email_code: 'email_address_id',
  phone_code: 'phone_number_id',
  reset_password_email_code: 'email_address_id',
  reset_password_phone_code: 'phone_number_id',
};

const PASSWORD_REJECTION = {
  pwned: {
    code: 'form_password_pwned',
    message: 'Password has been found in an online data breach. For account safety, please reset your password.',
  },
  compromised: {
    code: 'form_password_compromised',
    message:
      'Your password may be compromised. To protect your account, please continue with an alternative sign-in method. You will be required to reset your password after signing in.',
  },
} as const;

const MIN_PASSWORD_LENGTH = 8;

function rejected(code: string, message: string, status: number, meta: Record<string, unknown>) {
  return HttpResponse.json({ errors: [{ code, message, long_message: message, meta }] }, { status });
}

function isEmailAddress(identifier: string): boolean {
  return identifier.includes('@');
}

function emailId(index: number): string {
  return index === 0 ? EMAIL_ID : `${EMAIL_ID}_${index + 1}`;
}

/**
 * The code a `prepare_first_factor` or `prepare_second_factor` sends to an email address or phone number. Each email address after the first gets
 * its own, so a test can tell which address the sign-in's code went to.
 */
export function signInCodeFor(identificationId: string): string {
  const index = identificationId.startsWith(`${EMAIL_ID}_`) ? Number(identificationId.slice(EMAIL_ID.length + 1)) : 1;
  return index === 1 ? VERIFICATION_CODE : String(424242 + index).padStart(6, '0');
}

function firstFactorsFor(
  strategy: FakeSignInFirstFactor,
  identifier: string,
  user: FakeSignInUser,
): SignInFirstFactorJSON[] {
  if (strategy === 'email_code' || strategy === 'email_link') {
    const emails = user.emails?.length ? user.emails : [identifier];
    return emails.map((email, index) => ({
      strategy,
      email_address_id: emailId(index),
      safe_identifier: email,
      primary: index === 0,
    }));
  }
  if (strategy === 'reset_password_email_code') {
    return [{ strategy, email_address_id: EMAIL_ID, safe_identifier: user.emails?.[0] ?? identifier, primary: true }];
  }
  if (strategy === 'phone_code' || strategy === 'reset_password_phone_code') {
    return [
      { strategy, phone_number_id: PHONE_ID, safe_identifier: user.phoneNumber ?? '+15555550100', primary: true },
    ];
  }
  return [{ strategy }];
}

function maskedPhone(phoneNumber: string): string {
  return `+${'*'.repeat(phoneNumber.length - 3)}${phoneNumber.slice(-2)}`;
}

function listsNewDeviceChannels(user: FakeSignInUser): boolean {
  return Boolean(user.newDevice) && !user.hasTwoFactor;
}

function newDeviceEmail(email: string, index: number, identifier: string, user: FakeSignInUser): boolean {
  const typed = isEmailAddress(identifier) ? email === identifier : index === 0;
  return typed || (index === 0 && Boolean(user.clientTrustAllChannels));
}

function secondFactorsFor(
  strategy: FakeSignInSecondFactor,
  identifier: string,
  user: FakeSignInUser,
): SignInSecondFactorJSON[] {
  if (strategy === 'email_code' || strategy === 'email_link') {
    const emails = user.emails?.length ? user.emails : [identifier];
    return emails.flatMap((email, index) =>
      !listsNewDeviceChannels(user) || newDeviceEmail(email, index, identifier, user)
        ? [{ strategy, email_address_id: emailId(index), safe_identifier: email, primary: index === 0 }]
        : [],
    );
  }
  if (strategy === 'phone_code') {
    if (listsNewDeviceChannels(user) && !user.clientTrustAllChannels) {
      return [];
    }
    return [
      {
        strategy,
        phone_number_id: PHONE_ID,
        safe_identifier: maskedPhone(user.phoneNumber ?? '+15555550100'),
        primary: true,
      },
    ];
  }
  return [{ strategy }];
}

function matchingFactorId(
  factors: SignInFirstFactorJSON[] | SignInSecondFactorJSON[] | null,
  strategy: string,
  param: 'email_address_id' | 'phone_number_id',
  id: string | null,
): string | null {
  if (!id || !factors) {
    return null;
  }
  const match = factors.find(
    factor => factor.strategy === strategy && param in factor && (factor as Record<string, unknown>)[param] === id,
  );
  return match ? id : null;
}

function hasFirstFactor(user: FakeSignInUser, strategy: string): boolean {
  return (user.firstFactors ?? ['password']).some(factor => factor === strategy);
}

function userFor(identifier: string): UserJSON {
  const id = `user_sign_in_${identifier}`;
  return isEmailAddress(identifier)
    ? fapiUser({
        id,
        email_addresses: [fapiEmailAddress({ id: EMAIL_ID, email_address: identifier })],
      })
    : fapiUser({ id, username: identifier });
}

function signedInAs(client: ClientJSON, identifier: string) {
  return client.sessions.find(
    ({ user }) =>
      user.username === identifier || user.email_addresses.some(email => email.email_address === identifier),
  );
}

function isResetCode(strategy: string): boolean {
  return strategy === 'reset_password_email_code' || strategy === 'reset_password_phone_code';
}

function needsSecondFactor(signIn: SignInJSON): boolean {
  return signIn.status === 'needs_second_factor' || signIn.status === 'needs_client_trust';
}

const invalidStrategy = () =>
  rejected('strategy_for_user_invalid', 'This strategy is not valid for this account.', 422, {
    param_name: 'strategy',
  });

/**
 * Sign-in with an identifier, then a password or an email or SMS code, then a second factor or the new-device check
 * when the user has one, as FAPI answers it with enumeration protection off. A reset code answers `needs_new_password`,
 * and `reset_password` holds the new password until the sign-in creates its session, as FAPI does, and moves on to the
 * second factor or a session; it never asks for the new-device check, as FAPI does not after a reset. The right code
 * is `VERIFICATION_CODE`, and the right backup code is `BACKUP_CODE`. A sign-in a provider's button starts gets a
 * redirect to the provider, `returnFromOAuth()` plays the provider's answer, an empty create starts the sign-in over,
 * and a provider's new account transfers to a sign-up. It answers only once `users` or `oauth` is seeded, and leaves
 * every other sign-in request to the sign-up family's wallet, One Tap and transfer handlers.
 */
export function signInHandlers(
  state: { client: ClientJSON; environment: FapiEnvironment; signIn: FakeSignInState },
  fapiUrl: (path: string) => string,
) {
  const isSeeded = () =>
    Object.keys(state.signIn.users).length > 0 ||
    Object.keys(state.signIn.oauth).length > 0 ||
    state.signIn.oauthStartsWithoutHandOff;
  const current = (id: unknown) =>
    typeof id === 'string' && id.startsWith(ID_PREFIX) && state.client.sign_in?.id === id
      ? state.client.sign_in
      : undefined;
  const afterFirstFactor = (signIn: SignInJSON, user: FakeSignInUser) => {
    if (!user.secondFactors?.length) {
      return completed(signIn);
    }
    const next: SignInJSON = {
      ...signIn,
      status: user.newDevice ?? 'needs_second_factor',
      ...(user.newDevice ? { client_trust_state: 'new' as const } : {}),
      supported_second_factors: user.secondFactors.flatMap(secondFactor =>
        secondFactorsFor(secondFactor, signIn.identifier, user),
      ),
    };
    state.client = { ...state.client, sign_in: next };
    return envelope(next, state.client);
  };
  const completedWith = (signIn: SignInJSON, user: UserJSON) => {
    const tasks = state.signIn.sessionTasks;
    const session = fapiSession({
      id: `sess_${signIn.id}`,
      user,
      ...(tasks?.length ? { status: 'pending' as const, tasks } : {}),
    });
    const complete = {
      ...signIn,
      status: 'complete',
      supported_first_factors: null,
      supported_second_factors: null,
      created_session_id: session.id,
    };
    return { complete, sessions: [...state.client.sessions, session] };
  };
  const newPasswords = new Map<string, string>();
  const completed = (signIn: SignInJSON) => {
    const user = state.signIn.users[signIn.identifier];
    const password = newPasswords.get(signIn.id);
    if (user && password !== undefined) {
      state.signIn.users = { ...state.signIn.users, [signIn.identifier]: { ...user, password } };
    }
    const { complete, sessions } = completedWith(signIn, userFor(signIn.identifier));
    state.client = { ...state.client, sessions, sign_in: null };
    return envelope(complete, state.client);
  };
  const nextId = () => `${ID_PREFIX}${state.signIn.creations.length}`;
  const store = (signIn: SignInJSON) => {
    state.client = { ...state.client, sign_in: signIn };
    return envelope(signIn, state.client);
  };

  const startOAuth = (body: URLSearchParams) => {
    const strategy = body.get('strategy') ?? '';
    const provider =
      state.environment.user_settings.social[strategy as keyof FapiEnvironment['user_settings']['social']];
    if (!provider?.enabled || !provider.authenticatable) {
      return rejected('form_param_value_invalid', 'strategy does not match one of the allowed values.', 422, {
        param_name: 'strategy',
      });
    }
    if (!body.get('redirect_url')) {
      return rejected('form_conditional_param_missing', 'redirect_url must be included.', 422, {
        param_name: 'redirect_url',
      });
    }
    return store(
      fapiSignIn({
        id: nextId(),
        identifier: '',
        status: 'needs_identifier',
        first_factor_verification: fapiVerification(
          strategy,
          state.signIn.oauthStartsWithoutHandOff
            ? {}
            : { external_verification_redirect_url: `https://oauth.example/authorize?strategy=${strategy}` },
        ),
      }),
    );
  };

  state.signIn.returnFromOAuth = () => {
    const signIn = state.client.sign_in;
    const verification = signIn?.first_factor_verification;
    const account = verification ? state.signIn.oauth[verification.strategy] : undefined;
    if (!signIn || !verification || !account) {
      throw new Error('No OAuth sign-in to return from');
    }
    const { external_verification_redirect_url: _left, ...returned } = verification;
    const withVerification = (changes: Partial<VerificationJSON>): SignInJSON => ({
      ...signIn,
      first_factor_verification: { ...returned, ...changes },
    });
    const failed = (status: VerificationJSON['status'], code: string, message: string, meta = {}) =>
      withVerification({ status, error: { code, message, long_message: message, meta } });
    if ('error' in account) {
      const { code, message, meta } = account.error;
      state.client = { ...state.client, sign_in: failed('unverified', code, message, meta) };
      return;
    }
    if ('signedInSession' in account) {
      state.client = {
        ...state.client,
        sign_in: failed('failed', 'identifier_already_signed_in', "You're already signed in.", {
          session_id: account.signedInSession,
        }),
      };
      return;
    }
    if ('newUser' in account) {
      state.client = {
        ...state.client,
        sign_in: failed('transferable', 'external_account_not_found', 'The External Account was not found.'),
      };
      return;
    }
    const user = state.signIn.users[account.identifier];
    const identified = { ...withVerification({ status: 'verified' }), identifier: account.identifier };
    if (account.needsFirstFactor) {
      state.client = {
        ...state.client,
        sign_in: {
          ...identified,
          status: 'needs_first_factor',
          first_factor_verification: null,
          supported_first_factors: (user?.firstFactors ?? ['password']).flatMap(strategy =>
            firstFactorsFor(strategy, account.identifier, user ?? {}),
          ),
        },
      };
      return;
    }
    if (user?.requiresNewPassword) {
      state.client = { ...state.client, sign_in: { ...identified, status: 'needs_new_password' } };
      return;
    }
    if (user?.secondFactors?.length) {
      state.client = {
        ...state.client,
        sign_in: {
          ...identified,
          status: 'needs_second_factor',
          supported_second_factors: user.secondFactors.flatMap(secondFactor =>
            secondFactorsFor(secondFactor, account.identifier, user),
          ),
        },
      };
      return;
    }
    const { complete, sessions } = completedWith(identified, userFor(account.identifier));
    state.client = account.completesBeforeReturn
      ? {
          ...state.client,
          sessions,
          sign_in: null,
          last_active_session_id: complete.created_session_id,
          last_authentication_strategy: verification.strategy,
        }
      : { ...state.client, sessions, sign_in: complete as unknown as SignInJSON };
  };

  return [
    http.post(fapiUrl('/v1/client/sign_ins'), async ({ request }) => {
      const body = new URLSearchParams(await request.clone().text());
      const identifier = body.get('identifier');
      if (!isSeeded() || body.has('transfer')) {
        return undefined;
      }
      if (body.get('strategy')?.startsWith('oauth_')) {
        state.signIn.creations.push(body);
        return startOAuth(body);
      }
      if (identifier === null && !body.has('strategy')) {
        state.signIn.creations.push(body);
        return store(fapiSignIn({ id: nextId(), identifier: '', status: 'needs_identifier' }));
      }
      if (identifier === null || body.has('strategy')) {
        return undefined;
      }
      state.signIn.creations.push(body);
      const session = signedInAs(state.client, identifier);
      if (session) {
        return rejected('identifier_already_signed_in', "You're already signed in.", 400, {
          param_name: 'identifier',
          session_id: session.id,
        });
      }
      const user = Object.hasOwn(state.signIn.users, identifier) ? state.signIn.users[identifier] : undefined;
      if (!user) {
        return rejected('form_identifier_not_found', "Couldn't find your account.", 422, { param_name: 'identifier' });
      }
      const signIn = fapiSignIn({
        id: nextId(),
        identifier,
        supported_first_factors: (user.firstFactors ?? ['password']).flatMap(strategy =>
          firstFactorsFor(strategy, identifier, user),
        ),
      });
      state.client = { ...state.client, sign_in: signIn };
      return envelope(signIn, state.client);
    }),
    http.post(fapiUrl('/v1/client/sign_ins/:id/prepare_first_factor'), async ({ params, request }) => {
      const signIn = current(params.id);
      if (!signIn) {
        return isSeeded() ? missing() : undefined;
      }
      const body = new URLSearchParams(await request.text());
      const strategy = body.get('strategy') ?? '';
      const param = CODE_PARAM[strategy];
      const user = state.signIn.users[signIn.identifier];
      const identificationId = param
        ? matchingFactorId(signIn.supported_first_factors, strategy, param, body.get(param))
        : null;
      if (!user || !identificationId || !hasFirstFactor(user, strategy)) {
        return invalidStrategy();
      }
      state.signIn.preparations.push({ signInId: signIn.id, strategy, identificationId });
      const prepared: SignInJSON = { ...signIn, first_factor_verification: fapiVerification(strategy) };
      state.client = { ...state.client, sign_in: prepared };
      return envelope(prepared, state.client);
    }),
    http.post(fapiUrl('/v1/client/sign_ins/:id/attempt_first_factor'), async ({ params, request }) => {
      const signIn = current(params.id);
      if (!signIn) {
        return isSeeded() ? missing() : undefined;
      }
      const body = new URLSearchParams(await request.text());
      const strategy = body.get('strategy') ?? '';
      state.signIn.attempts.push({ signInId: signIn.id, strategy });
      const user = state.signIn.users[signIn.identifier];
      if (!user || !hasFirstFactor(user, strategy)) {
        return invalidStrategy();
      }
      if (strategy === 'password' && body.get('password') !== user.password) {
        return rejected('form_password_incorrect', 'Password is incorrect. Try again, or use another method.', 422, {
          param_name: 'password',
        });
      }
      if (strategy === 'password' && user.passwordRejection) {
        const { code, message } = PASSWORD_REJECTION[user.passwordRejection];
        return rejected(code, message, 422, { param_name: 'password' });
      }
      if (strategy !== 'password' && signIn.first_factor_verification?.strategy !== strategy) {
        return rejected('verification_missing', 'This verification is missing.', 400, {});
      }
      if (strategy !== 'password' && signIn.first_factor_verification?.status === 'verified') {
        return rejected('verification_already_verified', 'This verification has already been verified.', 400, {});
      }
      const target = state.signIn.preparations.findLast(preparation => preparation.signInId === signIn.id);
      if (strategy !== 'password' && body.get('code') !== signInCodeFor(target?.identificationId ?? '')) {
        return rejected('form_code_incorrect', 'Incorrect code', 422, { param_name: 'code' });
      }
      const verified: SignInJSON = {
        ...signIn,
        first_factor_verification: fapiVerification(strategy, { status: 'verified' }),
      };
      if (isResetCode(strategy) || (strategy === 'password' && user.requiresNewPassword)) {
        const needsNewPassword: SignInJSON = { ...verified, status: 'needs_new_password' };
        state.client = { ...state.client, sign_in: needsNewPassword };
        return envelope(needsNewPassword, state.client);
      }
      return afterFirstFactor(verified, user);
    }),
    http.post(fapiUrl('/v1/client/sign_ins/:id/reset_password'), async ({ params, request }) => {
      const signIn = current(params.id);
      if (!signIn) {
        return isSeeded() ? missing() : undefined;
      }
      const body = new URLSearchParams(await request.text());
      const password = body.get('password') ?? '';
      state.signIn.passwordResets.push({
        signInId: signIn.id,
        password,
        signOutOfOtherSessions: body.get('sign_out_of_other_sessions'),
      });
      const user = state.signIn.users[signIn.identifier];
      if (!user || signIn.status !== 'needs_new_password') {
        return rejected('verification_missing', 'This verification is missing.', 400, {});
      }
      if (password.length < MIN_PASSWORD_LENGTH) {
        return rejected(
          'form_password_length_too_short',
          `Passwords must be ${MIN_PASSWORD_LENGTH} characters or more.`,
          422,
          { param_name: 'password' },
        );
      }
      newPasswords.set(signIn.id, password);
      return afterFirstFactor(signIn, { ...user, newDevice: undefined });
    }),
    http.post(fapiUrl('/v1/client/sign_ins/:id/prepare_second_factor'), async ({ params, request }) => {
      const signIn = current(params.id);
      if (!signIn) {
        return isSeeded() ? missing() : undefined;
      }
      const body = new URLSearchParams(await request.text());
      const strategy = body.get('strategy') ?? '';
      const param = CODE_PARAM[strategy];
      const identificationId = param
        ? matchingFactorId(signIn.supported_second_factors, strategy, param, body.get(param))
        : null;
      if (!needsSecondFactor(signIn) || !identificationId) {
        return invalidStrategy();
      }
      state.signIn.secondFactorPreparations.push({ signInId: signIn.id, strategy, identificationId });
      const prepared: SignInJSON = { ...signIn, second_factor_verification: fapiVerification(strategy) };
      state.client = { ...state.client, sign_in: prepared };
      return envelope(prepared, state.client);
    }),
    http.post(fapiUrl('/v1/client/sign_ins/:id/attempt_second_factor'), async ({ params, request }) => {
      const signIn = current(params.id);
      if (!signIn) {
        return isSeeded() ? missing() : undefined;
      }
      const body = new URLSearchParams(await request.text());
      const strategy = body.get('strategy') ?? '';
      state.signIn.secondFactorAttempts.push({ signInId: signIn.id, strategy });
      if (!needsSecondFactor(signIn) || !signIn.supported_second_factors.some(factor => factor.strategy === strategy)) {
        return invalidStrategy();
      }
      if (strategy in CODE_PARAM && signIn.second_factor_verification?.strategy !== strategy) {
        return rejected('verification_missing', 'This verification is missing.', 400, {});
      }
      const target = state.signIn.secondFactorPreparations.findLast(preparation => preparation.signInId === signIn.id);
      const code =
        strategy === 'backup_code'
          ? BACKUP_CODE
          : strategy in CODE_PARAM
            ? signInCodeFor(target?.identificationId ?? '')
            : VERIFICATION_CODE;
      if (body.get('code') !== code) {
        return rejected('form_code_incorrect', 'Incorrect code', 422, { param_name: 'code' });
      }
      return completed({
        ...signIn,
        ...(signIn.client_trust_state ? { client_trust_state: 'known' as const } : {}),
        second_factor_verification: fapiVerification(strategy, { status: 'verified' }),
      });
    }),
    http.post(fapiUrl('/v1/client/sign_ups'), async ({ request }) => {
      const body = new URLSearchParams(await request.clone().text());
      const signIn = state.client.sign_in;
      const verification = signIn?.first_factor_verification;
      const account = verification ? state.signIn.oauth[verification.strategy] : undefined;
      if (body.get('transfer') !== 'true' || verification?.status !== 'transferable' || !account) {
        return undefined;
      }
      if (!('newUser' in account)) {
        return rejected('form_param_missing', 'This sign-in has no account to transfer.', 422, {});
      }
      state.signIn.transfers.push(body);
      const { emailAddress, missingFields = [] } = account.newUser;
      const signUp = fapiSignUp({
        id: `sua_transfer_${state.signIn.transfers.length}`,
        email_address: emailAddress,
        external_account_strategy: verification.strategy,
        missing_fields: [...missingFields],
        required_fields: [...missingFields],
      });
      if (missingFields.length > 0) {
        state.client = { ...state.client, sign_in: null, sign_up: signUp };
        return envelope(signUp, state.client);
      }
      const session = fapiSession({
        id: `sess_${signUp.id}`,
        user: fapiUser({
          id: `user_${signUp.id}`,
          email_addresses: [fapiEmailAddress({ id: EMAIL_ID, email_address: emailAddress })],
        }),
      });
      state.client = { ...state.client, sessions: [...state.client.sessions, session], sign_in: null, sign_up: null };
      return envelope(
        { ...signUp, status: 'complete', created_session_id: session.id, created_user_id: session.user.id },
        state.client,
      );
    }),
  ];
}
