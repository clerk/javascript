import type { SignInFirstFactorJSON } from '@clerk/shared/types';
import { http } from 'msw';

import { fapiEmailAddress, fapiSession, fapiSignIn, fapiUser, fapiVerification } from '../fapi';
import type { ClientJSON, SignInJSON, UserJSON } from '../wire';
import { envelope, errorResponse, missing, VERIFICATION_CODE } from './shared';

export type FakeSignInFirstFactor = 'password' | 'passkey' | 'email_code' | 'phone_code';

export interface FakeSignInUser {
  password?: string;
  /** What `supported_first_factors` lists for this user. Default `['password']`. */
  firstFactors?: readonly FakeSignInFirstFactor[];
  /** A user with a second factor gets `needs_second_factor` for the right first factor instead of a session. */
  secondFactors?: readonly 'totp'[];
  /** The number the `phone_code` factor sends to. Default `+15555550100`. */
  phoneNumber?: string;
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
}

export function createSignInState(seed: FakeSignInSeed = {}): FakeSignInState {
  return { users: seed.users ?? {}, creations: [], attempts: [], preparations: [] };
}

const ID_PREFIX = 'sia_identifier_';
const EMAIL_ID = 'idn_sign_in_email';
const PHONE_ID = 'idn_sign_in_phone';

const CODE_TARGETS: Partial<Record<string, { param: string; id: string }>> = {
  email_code: { param: 'email_address_id', id: EMAIL_ID },
  phone_code: { param: 'phone_number_id', id: PHONE_ID },
};

function rejected(code: string, message: string, status: number, meta: Record<string, unknown>) {
  return errorResponse({ errors: [{ code, message, long_message: message, meta }] }, { status });
}

function isEmailAddress(identifier: string): boolean {
  return identifier.includes('@');
}

function firstFactor(strategy: FakeSignInFirstFactor, identifier: string, user: FakeSignInUser): SignInFirstFactorJSON {
  if (strategy === 'email_code') {
    return { strategy, email_address_id: EMAIL_ID, safe_identifier: identifier, primary: true };
  }
  if (strategy === 'phone_code') {
    return { strategy, phone_number_id: PHONE_ID, safe_identifier: user.phoneNumber ?? '+15555550100', primary: true };
  }
  return { strategy };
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

const invalidStrategy = () =>
  rejected('strategy_for_user_invalid', 'This strategy is not valid for this account.', 422, {
    param_name: 'strategy',
  });

/**
 * Sign-in with an identifier, then a password or an email or SMS code, as FAPI answers it with enumeration protection
 * off. The right code is `VERIFICATION_CODE`. It answers only once `users` is seeded, and leaves every other sign-in
 * request to the sign-up family's wallet, One Tap and transfer handlers.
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
        supported_first_factors: (user.firstFactors ?? ['password']).map(strategy =>
          firstFactor(strategy, identifier, user),
        ),
      });
      state.client = { ...state.client, sign_in: signIn };
      return envelope(signIn, state.client);
    }),
    http.post(fapiUrl('/v1/client/sign_ins/:id/prepare_first_factor'), async ({ params, request }) => {
      const body = new URLSearchParams(await request.clone().text());
      const signIn = current(params.id);
      if (!signIn) {
        return isSeeded() ? missing() : undefined;
      }
      const strategy = body.get('strategy') ?? '';
      const target = CODE_TARGETS[strategy];
      const user = state.signIn.users[signIn.identifier];
      if (!user || !target || !hasFirstFactor(user, strategy) || body.get(target.param) !== target.id) {
        return invalidStrategy();
      }
      state.signIn.preparations.push({ signInId: signIn.id, strategy, identificationId: target.id });
      const prepared: SignInJSON = { ...signIn, first_factor_verification: fapiVerification(strategy) };
      state.client = { ...state.client, sign_in: prepared };
      return envelope(prepared, state.client);
    }),
    http.post(fapiUrl('/v1/client/sign_ins/:id/attempt_first_factor'), async ({ params, request }) => {
      const body = new URLSearchParams(await request.clone().text());
      const signIn = current(params.id);
      if (!signIn) {
        return isSeeded() ? missing() : undefined;
      }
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
      if (strategy !== 'password' && signIn.first_factor_verification?.strategy !== strategy) {
        return rejected('verification_missing', 'This verification is missing.', 400, {});
      }
      if (strategy !== 'password' && body.get('code') !== VERIFICATION_CODE) {
        return rejected('form_code_incorrect', 'Incorrect code', 422, { param_name: 'code' });
      }
      const verified = fapiVerification(strategy, { status: 'verified' });
      if (user.secondFactors?.length) {
        const needsSecondFactor: SignInJSON = {
          ...signIn,
          status: 'needs_second_factor',
          first_factor_verification: verified,
          supported_second_factors: user.secondFactors.map(secondFactor => ({ strategy: secondFactor })),
        };
        state.client = { ...state.client, sign_in: needsSecondFactor };
        return envelope(needsSecondFactor, state.client);
      }
      const session = fapiSession({ id: `sess_${signIn.id}`, user: userFor(signIn.identifier) });
      const complete: SignInJSON = {
        ...signIn,
        status: 'complete',
        supported_first_factors: null,
        first_factor_verification: verified,
        created_session_id: session.id,
      };
      state.client = { ...state.client, sessions: [...state.client.sessions, session], sign_in: null };
      return envelope(complete, state.client);
    }),
  ];
}
