import { render as renderReact, type RenderOptions, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';

import { currentUser } from './actions';
import { sleep } from './sleep';

/**
 * Renders a component and waits for the DOM to settle, so content shown on the first frame
 * (a positioned popup, a focused field) is there when it resolves.
 *
 * @example
 * ```ts
 * await render(<Menu.Root>…</Menu.Root>);
 * await click(query.button('Actions'));
 * const { rerender } = await render(<Badge>New</Badge>);
 * await rerender(<Badge>Seen</Badge>);
 * ```
 */
export async function render(ui: ReactElement, options?: RenderOptions): Promise<Rendered> {
  currentUser();
  const result = renderReact(ui, options);
  await sleep();
  return {
    ...result,
    rerender: async next => {
      result.rerender(next);
      await sleep();
    },
  };
}

export type Rendered = Omit<RenderResult, 'rerender'> & {
  /** Renders new UI in place of the old and waits for the DOM to settle, as `render` does. */
  rerender(ui: ReactElement): Promise<void>;
};
