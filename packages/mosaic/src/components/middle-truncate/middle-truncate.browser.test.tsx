import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { MiddleTruncate } from '.';

afterEach(() => cleanup());

function renderIn(value: string, tail: number, extraWidth: number) {
  render(
    <div
      data-testid='box'
      style={{ font: '16px sans-serif' }}
    >
      <MiddleTruncate tail={tail}>{value}</MiddleTruncate>
    </div>,
  );
  const tailWidth = screen.getByText(value.slice(-tail)).getBoundingClientRect().width;
  screen.getByTestId('box').style.width = `${tailWidth + extraWidth}px`;
}

function isEllipsisShown() {
  return getComputedStyle(screen.getByText('…')).display !== 'none';
}

describe('MiddleTruncate', () => {
  it('shows the ellipsis when a one-grapheme head is clipped', () => {
    renderIn('a@clerk.dev', 10, 3);

    expect(isEllipsisShown()).toBe(true);
  });

  it('shows the ellipsis when a longer head is clipped', () => {
    renderIn('alexander@clerk.dev', 10, 20);

    expect(isEllipsisShown()).toBe(true);
  });

  it('hides the ellipsis when the whole value fits', () => {
    renderIn('a@clerk.dev', 10, 40);

    expect(isEllipsisShown()).toBe(false);
  });

  it('hides the ellipsis when the whole value fits exactly', () => {
    render(
      <div
        data-testid='box'
        style={{ font: '16px sans-serif', width: 'max-content' }}
      >
        <MiddleTruncate tail={10}>a@clerk.dev</MiddleTruncate>
      </div>,
    );
    const box = screen.getByTestId('box');
    box.style.width = `${box.getBoundingClientRect().width}px`;

    expect(isEllipsisShown()).toBe(false);
  });
});
