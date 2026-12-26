import { describe, expect, it } from 'vitest';

import { encodeBase64Url, toArrayBuffer } from '../src/utils';

describe('toArrayBuffer', () => {
  const bytes = new Uint8Array([9, 1, 2, 9]);

  it('encodes only the selected registration bytes', () => {
    expect(encodeBase64Url(toArrayBuffer(bytes.subarray(1, 3)))).toBe('AQI');
    expect(encodeBase64Url(toArrayBuffer(new DataView(bytes.buffer, 1, 2)))).toBe('AQI');
    expect(encodeBase64Url(toArrayBuffer(bytes.subarray(1, 1)))).toBe('');
  });

  it('preserves raw buffers', () => {
    expect(toArrayBuffer(bytes.buffer)).toBe(bytes.buffer);
  });
});
