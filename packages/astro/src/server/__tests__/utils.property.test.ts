import { constants } from '@clerk/backend/internal';
import { describe, expect, it } from 'vitest';

import { isRedirect } from '../utils';

const STATUSES = Array.from({ length: 400 }, (_, i) => 200 + i);
const LOCATION_REDIRECTS = new Set([301, 302, 303, 307, 308]);

const response = (status: number, clerkRedirect?: string) =>
  new Response(null, {
    status,
    headers: clerkRedirect === undefined ? {} : { [constants.Headers.ClerkRedirectTo]: clerkRedirect },
  });

describe('isRedirect, every status from 200 to 599', () => {
  it('is true for every status when the Clerk redirect header is true', () => {
    for (const status of STATUSES) {
      expect(isRedirect(response(status, 'true')), String(status)).toBe(true);
    }
  });

  it('is false for every non-3xx status without the Clerk redirect header, whatever else the header says', () => {
    for (const status of STATUSES.filter(s => s < 300 || s > 399)) {
      for (const header of [undefined, 'false', 'TRUE', '']) {
        expect(isRedirect(response(status, header)), `${status} ${header}`).toBe(false);
      }
    }
  });

  it.fails(
    'without the Clerk redirect header, is true only for statuses that redirect with a Location (300 and 304 do not)',
    () => {
      for (const status of STATUSES) {
        expect(isRedirect(response(status)), String(status)).toBe(LOCATION_REDIRECTS.has(status));
      }
    },
  );
});
