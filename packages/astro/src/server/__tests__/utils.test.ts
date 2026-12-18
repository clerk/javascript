import { constants } from '@clerk/backend/internal';
import { describe, expect, it } from 'vitest';

import { isRedirect } from '../utils';

const response = (status: number, clerkRedirect?: string) =>
  new Response(null, {
    status,
    headers: clerkRedirect === undefined ? {} : { [constants.Headers.ClerkRedirectTo]: clerkRedirect },
  });

describe('isRedirect', () => {
  it.each([301, 302, 303, 307, 308])('is true for a %i response', status => {
    expect(isRedirect(response(status))).toBe(true);
  });

  it('is true for a non-redirect status when the Clerk redirect header is true', () => {
    expect(isRedirect(response(200, 'true'))).toBe(true);
  });

  it.each([undefined, 'false', 'TRUE', ''])(
    'is false for a 200 response when the Clerk redirect header is %j',
    header => {
      expect(isRedirect(response(200, header))).toBe(false);
    },
  );
});
