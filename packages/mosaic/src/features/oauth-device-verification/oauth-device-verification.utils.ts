import type { OAuthDeviceVerificationStatus } from '@clerk/shared/types';

import type { OAuthDeviceVerificationOutcome } from './oauth-device-verification.types';

export const USER_CODE_LENGTH = 8;
export const USER_CODE_GROUP_LENGTH = 4;

const USER_CODE_PATTERN = /^[BCDFGHJKLMNPQRSTVWXZ]{8}$/;
const USER_CODE_SEPARATOR_PATTERN = /[-\p{White_Space}]/gu;

export function normalizeOAuthDeviceUserCode(value: string): string {
  return value.toUpperCase().replace(USER_CODE_SEPARATOR_PATTERN, '');
}

export function isValidOAuthDeviceUserCode(value: string): boolean {
  return USER_CODE_PATTERN.test(normalizeOAuthDeviceUserCode(value));
}

type LookupStep = 'confirmation' | OAuthDeviceVerificationOutcome;

const LOOKUP_STATUS_STEPS = {
  pending: 'confirmation',
  approved: 'alreadyApproved',
  denied: 'alreadyDenied',
  consumed: 'consumed',
} as const satisfies Record<OAuthDeviceVerificationStatus, LookupStep>;

const LOOKUP_ERROR_STEPS = {
  resource_not_found: 'entry',
  oauth_device_code_expired: 'expired',
  too_many_requests: 'rateLimited',
} as const satisfies Record<string, 'entry' | OAuthDeviceVerificationOutcome>;

const DECISION_ERROR_STEPS = {
  oauth_device_code_expired: 'expired',
  too_many_requests: 'rateLimited',
  bad_request: 'alreadyDecided',
} as const satisfies Record<string, OAuthDeviceVerificationOutcome>;

function stepFor<T extends string>(table: Readonly<Record<string, T>>, key: string | undefined, fallback: T): T {
  return (key !== undefined && Object.hasOwn(table, key) ? table[key] : undefined) ?? fallback;
}

export function lookupStep(status: string): LookupStep {
  return stepFor<LookupStep>(LOOKUP_STATUS_STEPS, status, 'error');
}

export function lookupErrorStep(code: string | undefined): 'entry' | OAuthDeviceVerificationOutcome {
  return stepFor<'entry' | OAuthDeviceVerificationOutcome>(LOOKUP_ERROR_STEPS, code, 'error');
}

export function decisionErrorStep(code: string | undefined): OAuthDeviceVerificationOutcome {
  return stepFor<OAuthDeviceVerificationOutcome>(DECISION_ERROR_STEPS, code, 'error');
}
