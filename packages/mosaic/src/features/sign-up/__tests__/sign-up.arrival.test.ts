import type { SignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import { describe, expect, it } from 'vitest';

import type { SignUpArrivalFacts } from '../sign-up.arrival';
import { redeemsTicket, signUpArrival } from '../sign-up.arrival';

const start: SignUpNextStep = { type: 'start' };
const fields: SignUpNextStep = { type: 'fields', fields: ['username'] };
const complete: SignUpNextStep = { type: 'complete', createdSessionId: 'sess_1' };
const transfer: SignUpNextStep = { type: 'transfer' };
const enterpriseSso: SignUpNextStep = { type: 'enterprise_sso' };

function facts(overrides: Partial<SignUpArrivalFacts> = {}): SignUpArrivalFacts {
  return {
    route: 'start',
    step: start,
    session: { type: 'none' },
    isSingleSession: true,
    isTaskLoaded: false,
    hasTicket: false,
    hasReturnError: false,
    routeFacts: { hasEmailLink: false, canChooseWallet: false },
    ...overrides,
  };
}

const signedIn = { session: { type: 'active' } } as const;

describe('signUpArrival', () => {
  it.each<[string, Partial<SignUpArrivalFacts>, string]>([
    ['a plain visit', {}, 'visit'],
    ['a signed-in visitor in single-session mode', signedIn, 'leave'],
    ['a visit with a ticket', { hasTicket: true }, 'ticket'],
    [
      'a ticket on a route the sign-up does not allow, which lands on start',
      { route: 'continue', hasTicket: true },
      'ticket',
    ],
    ['a visit to the callback route', { route: 'ssoCallback', step: fields }, 'return'],
    ['a visit to start on a sign-up whose return another component failed', { hasReturnError: true }, 'return'],
    ['a visit to the route an email link opens', { route: 'verify' }, 'emailLink'],
    ['a sign-up that is already complete', { step: complete }, 'finish'],
    ['a sign-up that transfers to sign-in', { step: transfer }, 'finish'],
    [
      'a visit to the enterprise route',
      { route: 'enterpriseConnections', step: enterpriseSso },
      'enterpriseConnections',
    ],
  ])('reads %s as its intent', (_, overrides, intent) => {
    expect(signUpArrival(facts(overrides)).intent).toBe(intent);
  });

  it.each<[string, Partial<SignUpArrivalFacts>, string]>([
    ['the email link route over a signed-in visitor', { route: 'verify', ...signedIn }, 'emailLink'],
    ['the email link route over a complete sign-up', { route: 'verify', step: complete }, 'emailLink'],
    ['the callback route over a complete sign-up', { route: 'ssoCallback', step: complete }, 'return'],
    ['a complete sign-up over the enterprise route', { route: 'enterpriseConnections', step: complete }, 'finish'],
    ['a complete sign-up over a ticket', { step: complete, hasTicket: true }, 'finish'],
    [
      'the enterprise route over a ticket',
      { route: 'enterpriseConnections', step: enterpriseSso, hasTicket: true },
      'enterpriseConnections',
    ],
  ])('puts %s', (_, overrides, intent) => {
    expect(signUpArrival(facts(overrides)).intent).toBe(intent);
  });

  it.each<[string, Partial<SignUpArrivalFacts>]>([
    ['on the callback route', { route: 'ssoCallback' }],
    ['on start with a failed return', { hasReturnError: true }],
    ['with a complete sign-up', { step: complete }],
    ['with a ticket', { hasTicket: true }],
  ])('leaves, and starts no other arrival work, for a signed-in visitor in single-session mode %s', (_, overrides) => {
    expect(signUpArrival(facts({ ...overrides, ...signedIn })).intent).toBe('leave');
  });

  it('does not leave when the instance allows several sessions', () => {
    expect(signUpArrival(facts({ ...signedIn, isSingleSession: false })).intent).toBe('visit');
  });

  it('records the session the visitor arrived with', () => {
    expect(signUpArrival(facts(signedIn)).sessionOnArrival).toBe('active');
    expect(signUpArrival(facts()).sessionOnArrival).toBe('none');
  });

  it('marks only the email link route as an arrival for a result', () => {
    expect(signUpArrival(facts({ route: 'verify' })).arrivedForResult).toBe(true);
    expect(signUpArrival(facts({ route: 'ssoCallback' })).arrivedForResult).toBe(false);
  });
});

describe('redeemsTicket', () => {
  it('does not redeem while the session overrides the step', () => {
    expect(redeemsTicket(facts({ hasTicket: true }), { type: 'hold' })).toBe(false);
  });

  it('does not redeem on a route the sign-up keeps', () => {
    const verifyEmail: SignUpNextStep = { type: 'verify_email', target: 'a@example.com', sent: true };
    expect(redeemsTicket(facts({ hasTicket: true, route: 'verifyEmail', step: verifyEmail }), { type: 'none' })).toBe(
      false,
    );
  });
});
