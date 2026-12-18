import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@clerk/shared/keys', () => {
  return { getCookieSuffix: vi.fn() };
});
vi.mock('@clerk/shared/logger', () => {
  return { logger: { logOnce: vi.fn() } };
});
import { getCookieSuffix as getSharedCookieSuffix } from '@clerk/shared/keys';
import { logger } from '@clerk/shared/logger';

import { getCookieSuffix } from '../cookieSuffix';

describe('getCookieSuffix', () => {
  beforeEach(() => {
    (getSharedCookieSuffix as vi.Mock).mockRejectedValue(new Error('mocked error for insecure context'));
  });

  afterEach(() => {
    (getSharedCookieSuffix as vi.Mock).mockReset();
    (logger.logOnce as vi.Mock).mockReset();
  });

  describe('getCookieSuffix(publishableKey, subtle?)', () => {
    const cases: Array<[string, string]> = [
      ['pk_live_Y2xlcmsuY2xlcmsuZGV2JA', '1Z8AzTQD'],
      ['pk_test_Y2xlcmsuY2xlcmsuZGV2JA', 'QvfNY2dr'],
    ];

    test.each(cases)('given %p pk, returns %p cookie suffix', async (pk, expected) => {
      expect(await getCookieSuffix(pk)).toEqual(expected);
      expect(logger.logOnce).toHaveBeenCalledTimes(1);
    });

    test('omits special characters from the cookie suffix', async () => {
      const pk = 'pk_test_ZW5vdWdoLWFscGFjYS04Mi5jbGVyay5hY2NvdW50cy5sY2xjbGVyay5jb20k';
      expect(await getCookieSuffix(pk)).toEqual('jtYvyt_H');

      const pk2 = 'pk_test_eHh4eHh4LXhhYWFhYS1hYS5jbGVyay5hY2NvdW50cy5sY2xjbGVyay5jb20k';
      expect(await getCookieSuffix(pk2)).toEqual('tZJdb-5s');

      expect(logger.logOnce).toHaveBeenCalledTimes(2);
    });

    test('omits query and fragment from diagnostic log including encoded parameter names', async () => {
      const originalLocation = window.location;
      Object.defineProperty(window, 'location', {
        value: {
          href: 'https://admin.example.com/settings?x=1&%5F%5Fclerk_key_code=secret_code_123#%5F%5Fclerk_key_ticket=secret_ticket_456',
        },
        configurable: true,
        writable: true,
      });
      try {
        await getCookieSuffix('pk_live_Y2xlcmsuY2xlcmsuZGV2JA');
        expect(logger.logOnce).toHaveBeenCalledTimes(1);
        const msg = String((logger.logOnce as vi.Mock).mock.calls[0]?.[0] ?? '');
        expect(msg).toContain('url: https://admin.example.com/settings)');
        expect(msg).not.toContain('secret_code_123');
        expect(msg).not.toContain('secret_ticket_456');
        expect(msg).not.toContain('?');
        expect(msg).not.toContain('#');
      } finally {
        Object.defineProperty(window, 'location', { value: originalLocation, configurable: true, writable: true });
      }
    });
  });
});
