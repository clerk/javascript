import assert from 'node:assert/strict';
import { test } from 'node:test';

import { copiesFor, entrance, glide, steer, wrap } from './canvas-motion.ts';

void test('wrap keeps any offset inside one chunk, including negative ones', () => {
  assert.equal(wrap(0, 100), 0);
  assert.equal(wrap(250, 100), 50);
  assert.equal(wrap(-30, 100), 70);
  assert.equal(wrap(-300, 100), 0);
});

void test('glide moves by velocity and eases a thrown velocity back to the drift', () => {
  const thrown = { x: 0, y: 0, vx: 2, vy: -1 };
  const drift = { vx: 0.01, vy: 0 };
  const next = glide(thrown, drift, 16);
  assert.ok(next.x > 0 && next.x < 2 * 16);
  assert.ok(next.y < 0 && next.y > -16);
  assert.ok(next.vx < thrown.vx && next.vx > drift.vx);

  let state = thrown;
  for (let frame = 0; frame < 300; frame++) {
    state = glide(state, drift, 16);
  }
  assert.ok(Math.abs(state.vx - drift.vx) < 1e-6);
  assert.ok(Math.abs(state.vy - drift.vy) < 1e-6);
});

void test('glide covers the same distance at any frame rate', () => {
  const start = { x: 0, y: 0, vx: 1.5, vy: 0 };
  const drift = { vx: 0, vy: 0 };
  let at60 = start;
  for (let frame = 0; frame < 60; frame++) {
    at60 = glide(at60, drift, 1000 / 60);
  }
  let at120 = start;
  for (let frame = 0; frame < 120; frame++) {
    at120 = glide(at120, drift, 1000 / 120);
  }
  assert.ok(Math.abs(at60.x - at120.x) < 0.01);
});

void test('copiesFor covers the viewport at any offset with the fewest copies, with every other row shifted by half a chunk', () => {
  const covers = (
    viewport: { width: number; height: number },
    chunk: { width: number; height: number },
    copies: { columns: number; rows: number },
  ) => {
    const steps = 40;
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < steps; j++) {
        const x = wrap(i * (chunk.width / steps), chunk.width) - chunk.width;
        const y = wrap(j * ((chunk.height * 2) / steps), chunk.height * 2) - chunk.height * 2;
        for (let row = 0; row < copies.rows; row++) {
          const top = y + row * chunk.height;
          if (top >= viewport.height || top + chunk.height <= 0) {
            continue;
          }
          const left = x - (row % 2 === 1 ? chunk.width / 2 : 0);
          if (left > 0 || left + copies.columns * chunk.width < viewport.width) {
            return false;
          }
        }
        if (y + copies.rows * chunk.height < viewport.height) {
          return false;
        }
      }
    }
    return true;
  };
  const cases = [
    [
      { width: 1440, height: 900 },
      { width: 1408, height: 1320 },
    ],
    [
      { width: 1200, height: 800 },
      { width: 1500, height: 1000 },
    ],
    [
      { width: 3000, height: 800 },
      { width: 1500, height: 1000 },
    ],
    [
      { width: 2560, height: 1440 },
      { width: 1408, height: 1320 },
    ],
  ] as const;
  for (const [viewport, chunk] of cases) {
    const copies = copiesFor(viewport, chunk);
    assert.ok(covers(viewport, chunk, copies), `${JSON.stringify(viewport)} is covered`);
    assert.ok(
      !covers(viewport, chunk, { ...copies, columns: copies.columns - 1 }),
      `${JSON.stringify(viewport)} needs every column`,
    );
    assert.ok(
      !covers(viewport, chunk, { ...copies, rows: copies.rows - 1 }),
      `${JSON.stringify(viewport)} needs every row`,
    );
  }
  assert.deepEqual(copiesFor({ width: 1200, height: 800 }, { width: 0, height: 0 }), { columns: 1, rows: 1 });
});

void test('steer points the drift along the drag at the same speed', () => {
  const drift = { vx: -0.03, vy: -0.04 };
  const next = steer(drift, { vx: 2, vy: 0 });
  assert.ok(Math.abs(next.vx - 0.05) < 1e-9);
  assert.equal(next.vy, 0);
});

void test('steer keeps the drift when the drag had no direction', () => {
  const drift = { vx: -0.03, vy: -0.04 };
  assert.deepEqual(steer(drift, { vx: 0, vy: 0 }), drift);
});

void test('entrance spreads tiles over different delays and durations, the same on server and client', () => {
  const timings = Array.from({ length: 60 }, (_, seed) => entrance(seed));
  assert.deepEqual(entrance(7), entrance(7));
  for (const { delay, duration } of timings) {
    assert.ok(delay >= 0 && delay <= 700);
    assert.ok(duration >= 800 && duration <= 1800);
  }
  assert.ok(new Set(timings.map(t => Math.round(t.duration / 100))).size >= 8);
  assert.ok(new Set(timings.map(t => Math.round(t.delay / 100))).size >= 6);
});
