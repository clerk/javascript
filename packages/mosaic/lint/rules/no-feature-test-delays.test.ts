import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });

ruleTester.run('no-feature-test-delays', plugin.rules['no-feature-test-delays'], {
  valid: [
    `import { waitFor, screen } from '@testing-library/react';
     await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Saved'));`,
    `const pending = holdRequests('post', '/save'); pending.release();`,
    `import { waitFor } from '@testing-library/react'; await waitFor(assertReady, { timeout: 500 });`,
    `import { it } from 'vitest'; it('finishes', async () => {}, 5000);`,
    `import { screen } from '@testing-library/react'; await screen.findByRole('button', {}, { timeout: 3000 });`,
    `const transport = { waitFor() {} }; transport.waitFor('packet', { timeout: 20000 });`,
    `import { waitFor } from '@testing-library/react';
     function run(waitFor: Function) { waitFor('packet', { timeout: 20000 }); }`,
    `setTimeout(() => controller.abort(), 100);`,
    `function run(setTimeout: Function) { return new Promise(resolve => setTimeout(resolve, 100)); }`,
    `function run(Promise: any) { return new Promise(resolve => setTimeout(resolve, 100)); }`,
    `userEvent.setup({ delay: 20 });`,
    `await new Promise(resolve => requestAnimationFrame(resolve));`,
    `await image.decode(); element.getBoundingClientRect();`,
    `vi.useFakeTimers(); await vi.advanceTimersByTimeAsync(30000);`,
    `const value = new Promise(resolve => { request.then(resolve); });`,
  ],
  invalid: [
    ...[
      `await new Promise(resolve => setTimeout(() => resolve(), 100));`,
      `await new Promise(resolve => setTimeout(() => { resolve(); }, 100));`,
      `const settle = () => new Promise(resolve => setTimeout(resolve, 100));`,
      `await new Promise(done => window.setTimeout(done, 200));`,
      `await new Promise(done => globalThis['setTimeout'](done, 0));`,
      `await act(() => new Promise(resolve => { setTimeout(resolve, 300); }));`,
      `const sleep = () => new Promise(function (done) { return setTimeout(done, duration); });`,
      `vi.useFakeTimers(); vi.useRealTimers(); await new Promise(done => setTimeout(done, 100));`,
    ].map(code => ({ code, errors: [{ messageId: 'sleep' }] })),
    ...[
      `import { waitFor } from '@testing-library/react'; await waitFor(assertReady, { timeout: 12000 });`,
      `import { waitFor as until } from '@testing-library/dom'; await until(assertReady, { 'timeout': 12000 });`,
      `import { screen } from '@testing-library/react'; await screen.findByText('Saved', {}, { timeout: 12000 });`,
      `import { screen as ui } from '@testing-library/react'; await ui.findAllByRole('row', {}, { timeout: 12000 });`,
      `import * as rtl from '@testing-library/react'; await rtl.waitFor(assertReady, { timeout: 12000 });`,
      `import { within } from '@testing-library/react'; await within(table).findByText('Saved', {}, { timeout: 12000 });`,
      `import { it } from 'vitest'; it('loads', { timeout: 20000 }, async () => {});`,
      `import { test as check } from 'vitest'; check('loads', async () => {}, 20000);`,
      `import { it } from 'vitest'; it.each([1, 2])('loads %s', async () => {}, 20000);`,
      `import * as vitest from 'vitest'; vitest.test('loads', { timeout: 20000 }, async () => {});`,
      `import { it } from 'vitest'; it.skip('loads', async () => {}, 20000);`,
    ].map(code => ({ code, errors: [{ messageId: 'timeout' }] })),
  ],
});
