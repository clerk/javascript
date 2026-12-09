import type { SignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import { describe, expect, it } from 'vitest';

import type { AuthSessionOverride } from '../../auth-flow/auth-flow.types';
import type { SignUpRoute, SignUpRouteFacts, SignUpTaskKey } from '../sign-up.routes';
import { allowedRoute, correctRoute, detailsRouteFor, isSignedOutOnlyRoute, routeFor } from '../sign-up.routes';

const verifyEmail: SignUpNextStep = { type: 'verify_email', target: 'ada@example.com', sent: true };
const verifyPhone: SignUpNextStep = { type: 'verify_phone', target: '+15555550142', sent: true };
const fields: SignUpNextStep = { type: 'fields', fields: ['username'] };
const task = { type: 'task', key: 'choose-organization' } as const;
const noOverride = { type: 'none' } as const;
const byCode = { hasEmailLink: false, canChooseWallet: true, isCompletingReturn: false };
const byLink = { hasEmailLink: true, canChooseWallet: true, isCompletingReturn: false };

describe('sign-up corrected route', () => {
  it.each<[string, SignUpRoute, SignUpNextStep, SignUpRoute | undefined]>([
    ['stays on the step route', 'verifyEmail', verifyEmail, 'verifyEmail'],
    ['lets the user edit fields while the email verifies', 'continue', verifyEmail, 'continue'],
    ['lets the user edit fields while the phone verifies', 'continue', verifyPhone, 'continue'],
    ['moves a deep link ahead of the attempt to the step route', 'verifyEmail', fields, 'continue'],
    ['moves a route the attempt has not reached back to start', 'protectCheck', { type: 'start' }, 'start'],
    ['moves a verify route to the other verify route', 'verifyPhone', verifyEmail, 'verifyEmail'],
    [
      'stays under continue when the email verifies from there',
      'continueVerifyEmail',
      verifyEmail,
      'continueVerifyEmail',
    ],
    [
      'keeps the phone under continue after the email verifies there',
      'continueVerifyEmail',
      verifyPhone,
      'continueVerifyPhone',
    ],
    ['returns to continue for fields missing after a verify under it', 'continueVerifyPhone', fields, 'continue'],
    ['always allows start', 'start', verifyEmail, 'start'],
    ['allows the wallet chooser before a sign-up exists', 'wallets', { type: 'start' }, 'wallets'],
    ['allows the wallet chooser while another sign-up is in progress', 'wallets', fields, 'wallets'],
    [
      'keeps the screen while the sign-up completes',
      'verifyEmail',
      { type: 'complete', createdSessionId: 'sess_1' },
      'verifyEmail',
    ],
    ['keeps the screen while the sign-up transfers', 'continue', { type: 'transfer' }, 'continue'],
    [
      'sends protect from continue to its route under continue',
      'continue',
      { type: 'protect' },
      'continueProtectCheck',
    ],
    ['keeps the protect route under continue', 'continueProtectCheck', { type: 'protect' }, 'continueProtectCheck'],
    ['keeps start while enterprise SSO is pending', 'start', { type: 'enterprise_sso' }, 'start'],
    ['keeps continue while enterprise SSO is pending', 'continue', { type: 'enterprise_sso' }, 'continue'],
    ['sends enterprise SSO to its route', 'verifyEmail', { type: 'enterprise_sso' }, 'enterpriseConnections'],
    ['has no route for an unknown step', 'verifyEmail', { type: 'unknown' }, undefined],
    ['moves a task route back to start once signed out', 'taskChooseOrganization', { type: 'start' }, 'start'],
  ])('%s', (_, route, step, expected) => {
    expect(correctRoute(route, noOverride, step, byCode)).toBe(expected);
  });

  it.each<[string, SignUpRoute, SignUpNextStep, SignUpRoute | undefined]>([
    ['keeps the link screen once the phone is next', 'verifyEmail', verifyPhone, 'verifyEmail'],
    ['keeps the link screen once fields are next', 'verifyEmail', fields, 'verifyEmail'],
    ['keeps the link screen once a protect check is next', 'verifyEmail', { type: 'protect' }, 'verifyEmail'],
    ['keeps the link screen once enterprise SSO is next', 'verifyEmail', { type: 'enterprise_sso' }, 'verifyEmail'],
    ['keeps the link screen under continue', 'continueVerifyEmail', verifyPhone, 'continueVerifyEmail'],
    ['has no route for an unknown step', 'verifyEmail', { type: 'unknown' }, undefined],
    ['moves the phone screen to the link screen', 'verifyPhone', verifyEmail, 'verifyEmail'],
    ['moves the form ahead of the attempt to the step route', 'continue', { type: 'protect' }, 'continueProtectCheck'],
  ])('%s, when the email verifies by link', (_, route, step, expected) => {
    expect(correctRoute(route, noOverride, step, byLink)).toBe(expected);
  });

  it.each<[string, SignUpNextStep]>([
    ['before a sign-up exists', { type: 'start' }],
    ['while another sign-up is in progress', fields],
  ])('replaces the wallet chooser with start when there is no wallet to choose, %s', (_, step) => {
    expect(correctRoute('wallets', noOverride, step, { ...byCode, canChooseWallet: false })).toBe('start');
  });

  it.each<[string, SignUpRoute, AuthSessionOverride<SignUpTaskKey>, SignUpRoute]>([
    ['sends a session task to its route', 'verifyEmail', task, 'taskChooseOrganization'],
    ['moves the form to the task while one is pending', 'start', task, 'taskChooseOrganization'],
    [
      'keeps the task screen while the flow holds',
      'taskChooseOrganization',
      { type: 'hold' },
      'taskChooseOrganization',
    ],
    ['keeps the route once the flow is done', 'verifyEmail', { type: 'done' }, 'verifyEmail'],
  ])('%s', (_, route, override, expected) => {
    expect(correctRoute(route, override, verifyEmail, byCode)).toBe(expected);
  });

  it('sends a session task from the link screen to its route', () => {
    expect(correctRoute('verifyEmail', task, verifyPhone, byLink)).toBe('taskChooseOrganization');
  });

  it.each<[string, SignUpRoute, SignUpNextStep, SignUpRouteFacts, SignUpRoute | undefined]>([
    ['moves a provider return to start while the sign-up needs fields', 'ssoCallback', fields, byCode, 'start'],
    [
      'moves a provider return to start while the sign-up transfers',
      'ssoCallback',
      { type: 'transfer' },
      byCode,
      'start',
    ],
    [
      'moves an opened email link to the screen that waits for it while the sign-up completes',
      'verify',
      { type: 'complete', createdSessionId: 'sess_1' },
      byLink,
      'verifyEmail',
    ],
    [
      'moves an opened email link to the screen that waits for it while fields are next',
      'verify',
      fields,
      byLink,
      'verifyEmail',
    ],
    ['moves an opened email link to start when there is no sign-up', 'verify', { type: 'start' }, byCode, 'start'],
    [
      'keeps a provider return while it runs',
      'ssoCallback',
      fields,
      { ...byCode, isCompletingReturn: true },
      'ssoCallback',
    ],
    [
      'keeps an opened email link while it runs',
      'verify',
      { type: 'start' },
      { ...byLink, isCompletingReturn: true },
      'verify',
    ],
    [
      'still corrects a route that is not a return route while a return runs',
      'protectCheck',
      { type: 'start' },
      { ...byCode, isCompletingReturn: true },
      'start',
    ],
  ])('%s', (_, route, step, facts, expected) => {
    expect(correctRoute(route, noOverride, step, facts)).toBe(expected);
  });
});

describe('sign-up route the step allows, which stays in history when the flow moves on', () => {
  it.each<[string, SignUpRoute, SignUpNextStep, boolean]>([
    ['keeps the form while the email is verified', 'start', verifyEmail, true],
    ['keeps the continue form while the phone is verified', 'continue', verifyPhone, true],
    ['keeps the email route while the email is still to verify', 'verifyEmail', verifyEmail, true],
    ['drops the email route once the phone is next', 'verifyEmail', verifyPhone, false],
    ['drops the email route once fields are next', 'verifyEmail', fields, false],
    ['drops the email route under continue once the phone is next', 'continueVerifyEmail', verifyPhone, false],
  ])('%s', (_, route, step, expected) => {
    expect(allowedRoute(route, step)).toBe(expected);
  });
});

describe('sign-up route after a submit', () => {
  it.each<[string, SignUpRoute, SignUpNextStep, SignUpRoute]>([
    ['verifies at the base after start', 'start', verifyEmail, 'verifyEmail'],
    ['verifies under continue after continue', 'continue', verifyEmail, 'continueVerifyEmail'],
    ['verifies the phone under continue after continue', 'continue', verifyPhone, 'continueVerifyPhone'],
    ['runs protect under continue after continue', 'continue', { type: 'protect' }, 'continueProtectCheck'],
    [
      'verifies under continue after a protect check under continue',
      'continueProtectCheck',
      verifyEmail,
      'continueVerifyEmail',
    ],
    ['verifies at the base after a protect check from start', 'protectCheck', verifyEmail, 'verifyEmail'],
  ])('%s', (_, from, step, expected) => {
    expect(routeFor(step, from)).toBe(expected);
  });
});

describe('sign-up details route', () => {
  it.each<[SignUpRoute, 'start' | 'continue']>([
    ['verifyEmail', 'start'],
    ['verifyPhone', 'start'],
    ['continueVerifyEmail', 'continue'],
    ['continueVerifyPhone', 'continue'],
    ['protectCheck', 'start'],
    ['continueProtectCheck', 'continue'],
  ])('goes back from %s to %s', (route, expected) => {
    expect(detailsRouteFor(route)).toBe(expected);
  });
});

describe('sign-up routes only a signed-out visitor sees', () => {
  it.each<[SignUpRoute, boolean]>([
    ['start', true],
    ['wallets', true],
    ['enterpriseConnections', true],
    ['protectCheck', true],
    ['continueProtectCheck', true],
    ['continue', false],
    ['verifyEmail', false],
    ['verifyPhone', false],
    ['continueVerifyEmail', false],
    ['continueVerifyPhone', false],
    ['taskChooseOrganization', false],
    ['ssoCallback', false],
    ['verify', false],
  ])('%s: %s', (route, expected) => {
    expect(isSignedOutOnlyRoute(route)).toBe(expected);
  });
});
