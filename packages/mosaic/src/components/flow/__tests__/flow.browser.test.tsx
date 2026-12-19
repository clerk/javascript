import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { Flow } from '..';

afterEach(() => cleanup());

it('skips built-in motion for the viewport and steps supplied by a custom renderer', async () => {
  const flow = (value: string) => (
    <Flow.Root
      value={value}
      state={null}
      animation='none'
      data-testid='root'
      render={props => (
        <div {...props}>
          {props.children}
          <Flow.Step
            ids={['confirm']}
            data-testid='step'
          >
            <div style={{ height: 120 }}>Confirm</div>
          </Flow.Step>
        </div>
      )}
    >
      {() => <Flow.Step ids={['details']}>Details</Flow.Step>}
    </Flow.Root>
  );

  const { rerender } = render(flow('details'));
  const root = screen.getByTestId('root');
  await expect.poll(() => root.hasAttribute('data-initial')).toBe(false);
  rerender(flow('confirm'));

  const step = screen.getByTestId('step');
  expect(root.offsetHeight).toBe(120);
  expect(root.getAnimations({ subtree: true })).toHaveLength(0);
  expect(getComputedStyle(step).transform).toBe('none');
  expect(getComputedStyle(step).opacity).toBe('1');
});
