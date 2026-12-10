import { describe, expect, it } from 'vitest';

import { isValidOAuthDeviceUserCode, normalizeOAuthDeviceUserCode } from '../oauth-device-verification.utils';

describe('OAuth device user codes', () => {
  it.each([
    ['bfws-zbzm', 'BFWSZBZM'],
    [' bfws\t-\nzbzm ', 'BFWSZBZM'],
    ['BFWSZBZM', 'BFWSZBZM'],
    ['BFWS_ZBZM', 'BFWS_ZBZM'],
  ])('normalizes %j to %j', (input, expected) => {
    expect(normalizeOAuthDeviceUserCode(input)).toBe(expected);
  });

  it('removes Unicode whitespace and keeps other characters', () => {
    expect(normalizeOAuthDeviceUserCode('bfws - zb!m')).toBe('BFWSZB!M');
  });

  it.each(['bfws-zbzm', ' BFWS ZBZM ', 'bfwsz bzm'])('accepts %j', input => {
    expect(isValidOAuthDeviceUserCode(input)).toBe(true);
  });

  it.each(['AEIO-BCDF', 'BFWS-ZB2M', 'BFWS_ZBZM', 'BFWS-ZBZ', 'BFWS-ZBZMM'])('rejects %j', input => {
    expect(isValidOAuthDeviceUserCode(input)).toBe(false);
  });
});
