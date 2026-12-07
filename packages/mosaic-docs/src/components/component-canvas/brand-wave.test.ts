import assert from 'node:assert/strict';
import { test } from 'node:test';

import { waveDelays } from './brand-wave.ts';

void test('waveDelays spaces the tiles evenly in time, nearest first, however far apart they are', () => {
  const delays = waveDelays(
    [
      { x: 700, y: 0 },
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    { x: 0, y: 0 },
    800,
  );
  assert.deepEqual(delays, [800, 0, 400]);
});

void test('waveDelays starts a single tile at once', () => {
  assert.deepEqual(waveDelays([{ x: 5, y: 5 }], { x: 0, y: 0 }, 800), [0]);
});
