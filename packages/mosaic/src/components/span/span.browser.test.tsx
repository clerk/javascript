import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { EmptyState } from '../empty-state';
import { Span } from './span';

afterEach(cleanup);

it('inherits description typography even when the color changes', () => {
  render(
    <EmptyState.Root>
      <EmptyState.Label>Connection saved</EmptyState.Label>
      <EmptyState.Description>
        Managed under <Span>Access</Span> &gt; <Span color='foreground'>Connections</Span>
      </EmptyState.Description>
    </EmptyState.Root>,
  );

  const description = getComputedStyle(screen.getByText(/Managed under/));
  const access = screen.getByText('Access');
  const connections = screen.getByText('Connections');
  expect(access.tagName).toBe('SPAN');
  expect(getComputedStyle(access).color).toBe(description.color);
  expect(connections).toHaveClass('cl-span');
  expect(connections).toHaveAttribute('data-color', 'foreground');
  expect(getComputedStyle(connections).color).toBe(getComputedStyle(screen.getByText('Connection saved')).color);
  expect(getComputedStyle(connections).color).not.toBe(description.color);
  for (const phrase of [access, connections]) {
    const style = getComputedStyle(phrase);
    expect(style.fontSize).toBe(description.fontSize);
    expect(style.lineHeight).toBe(description.lineHeight);
  }
});
