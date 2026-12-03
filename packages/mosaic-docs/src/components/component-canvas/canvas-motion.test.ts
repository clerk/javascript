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

void test('copiesFor covers the viewport at any offset when every other row is shifted by half a chunk', () => {
  assert.deepEqual(copiesFor({ width: 1200, height: 800 }, { width: 1500, height: 1000 }), { columns: 3, rows: 3 });
  assert.deepEqual(copiesFor({ width: 3000, height: 800 }, { width: 1500, height: 1000 }), { columns: 4, rows: 3 });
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
