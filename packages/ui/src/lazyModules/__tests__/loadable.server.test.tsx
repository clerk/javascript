/**
 * @vitest-environment node
 */
import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

import { createLoadable, gate } from '../loadable';

const greetingModule = { Greeting: ({ name }: { name: string }) => <span>hello {name}</span> };

afterEach(() => {
  vi.restoreAllMocks();
});

it('renders nothing on the server without warnings, even when the module has loaded', async () => {
  const consoleError = vi.spyOn(console, 'error');
  const loadable = createLoadable('greeting', () => Promise.resolve(greetingModule));
  const Greeting = gate(loadable, m => m.Greeting);
  await loadable.load();

  const html = renderToString(
    <div>
      <Greeting name='ada' />
    </div>,
  );

  expect(html).toBe('<div></div>');
  expect(consoleError).not.toHaveBeenCalled();
});
