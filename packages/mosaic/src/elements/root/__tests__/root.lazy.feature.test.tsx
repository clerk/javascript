import { within } from '@testing-library/react';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { createClerk } from '../../../__tests__/feature/render';
import { switcherDefinition } from '../../switcher/switcher.definition';
import { createUIRoot } from '../root';

const gate = vi.hoisted(() => Promise.withResolvers<void>());

vi.mock('../../../features/switcher/switcher', async importOriginal => {
  await gate.promise;
  return importOriginal();
});

beforeAll(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', false);
});

afterAll(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
});

it('renders the fallback while the component is still downloading', async () => {
  serveFapi({
    client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1', first_name: 'Alice' }) })]),
  });
  const { clerk, load } = createClerk();
  await load();
  const root = createUIRoot({ clerk });
  const node = document.createElement('div');
  document.body.appendChild(node);

  root.mount(node, switcherDefinition, {
    fallback: {
      mount: el => {
        el.textContent = 'Waiting for Clerk';
      },
    },
  });

  expect(await within(node).findByText('Waiting for Clerk')).toBeInTheDocument();
  gate.resolve();
  expect(await within(node).findByRole('button', { name: /Open account menu/ })).toBeInTheDocument();

  root.destroy();
  node.remove();
});
