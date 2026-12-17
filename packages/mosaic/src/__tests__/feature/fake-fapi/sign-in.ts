import type {
  ClientJSON,
  SignInFirstFactorJSON,
  SignInJSON,
  SignInSecondFactorJSON,
  UserJSON,
} from '@clerk/shared/types';
import { http, HttpResponse } from 'msw';

import { fapiEmailAddress, fapiSession, fapiSignIn, fapiUser, fapiVerification } from '../fapi';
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

export interface FakeSignInSeed {
  /** Users by the identifier typed on start, an email address or a username. */
  users?: Record<string, FakeSignInUser>;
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
 * is `VERIFICATION_CODE`, and the right backup code is `BACKUP_CODE`. It answers only once `users` is seeded, and
 * leaves every other sign-in request to the sign-up family's wallet, One Tap and transfer handlers.
 */
export function signInHandlers(
  state: { client: ClientJSON; signIn: FakeSignInState },
  fapiUrl: (path: string) => string,
) {
  const isSeeded = () => Object.keys(state.signIn.users).length > 0;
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
  const newPasswords = new Map<string, string>();
  const completed = (signIn: SignInJSON) => {
    const user = state.signIn.users[signIn.identifier];
    const password = newPasswords.get(signIn.id);
    if (user && password !== undefined) {
      state.signIn.users = { ...state.signIn.users, [signIn.identifier]: { ...user, password } };
    }
    const session = fapiSession({ id: `sess_${signIn.id}`, user: userFor(signIn.identifier) });
    const complete = {
      ...signIn,
      status: 'complete',
      supported_first_factors: null,
      supported_second_factors: null,
      created_session_id: session.id,
    };
    state.client = { ...state.client, sessions: [...state.client.sessions, session], sign_in: null };
    return envelope(complete, state.client);
  };

  return [
    http.post(fapiUrl('/v1/client/sign_ins'), async ({ request }) => {
      const body = new URLSearchParams(await request.clone().text());
      const identifier = body.get('identifier');
      if (!isSeeded() || identifier === null || body.has('strategy') || body.has('transfer')) {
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
        id: `${ID_PREFIX}${state.signIn.creations.length}`,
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
  ];
}
