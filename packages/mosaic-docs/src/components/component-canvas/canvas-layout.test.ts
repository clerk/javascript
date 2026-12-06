import assert from 'node:assert/strict';
import { test } from 'node:test';

import { canvasColumns, canvasLayout, pack } from './canvas-layout.ts';

void test('pack places each tile at the first free spot, like grid-auto-flow: dense', () => {
  const placed = pack(
    [
      { slug: 'a', columns: 2, rows: 1 },
      { slug: 'b', columns: 2, rows: 2 },
      { slug: 'c', columns: 1, rows: 1 },
      { slug: 'd', columns: 1, rows: 1 },
    ],
    3,
  );
  assert.deepEqual(
    placed.map(({ slug, column, row }) => [slug, column, row]),
    [
      ['a', 0, 0],
      ['b', 0, 1],
      ['c', 2, 0],
      ['d', 2, 1],
    ],
  );
});

void test('the canvas layout fills its rectangle with no gaps', () => {
  const placed = pack(canvasLayout, canvasColumns);
  const height = Math.max(...placed.map(({ row, rows }) => row + rows));
  const area = placed.reduce((sum, { columns, rows }) => sum + columns * rows, 0);
  assert.equal(area, canvasColumns * height);
});

void test('no two tiles of the same size sit side by side along a full edge', () => {
  const placed = pack(canvasLayout, canvasColumns);
  const twins = placed.flatMap(a =>
    placed
      .filter(
        b =>
          a.slug < b.slug &&
          a.columns === b.columns &&
          a.rows === b.rows &&
          ((a.row === b.row && Math.abs(a.column - b.column) === a.columns) ||
            (a.column === b.column && Math.abs(a.row - b.row) === a.rows)),
      )
      .map(b => `${a.slug}/${b.slug}`),
  );
  assert.deepEqual(twins, []);
});

void test('brand tiles never touch, even across the repeated, brick-offset copies', () => {
  const placed = pack(canvasLayout, canvasColumns);
  const height = Math.max(...placed.map(({ row, rows }) => row + rows));
  const brand = placed.filter(tile => 'brand' in tile);
  const touching = brand.flatMap(a =>
    brand.flatMap(b =>
      [-1, 0, 1].flatMap(copyRow =>
        [-1, 0, 1]
          .filter(copyColumn => a !== b || copyRow !== 0 || copyColumn !== 0)
          .filter(copyColumn => {
            const column = b.column + copyColumn * canvasColumns + (copyRow === 0 ? 0 : canvasColumns / 2);
            const row = b.row + copyRow * height;
            return (
              column <= a.column + a.columns &&
              a.column <= column + b.columns &&
              row <= a.row + a.rows &&
              a.row <= row + b.rows
            );
          })
          .map(() => `${a.slug}/${b.slug}`),
      ),
    ),
  );
  assert.deepEqual(touching, []);
});
