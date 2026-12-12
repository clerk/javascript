import { waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiEmailAddress, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { createClerk } from '../../../__tests__/feature/render';
import { defineElements } from '../..';

const alice = fapiUser({
  id: 'user_1',
  first_name: 'Alice',
  last_name: 'Smith',
  email_addresses: [fapiEmailAddress({ id: 'idn_alice', email_address: 'alice@example.com' })],
});

const trigger = 'Open account menu for Alice Smith';
const added: Element[] = [];

beforeAll(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', false);
  defineElements();
});

afterAll(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
});

afterEach(() => {
  added.splice(0).forEach(element => element.remove());
});

async function render(html: string) {
  serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user: alice })]) });
  const { clerk, load } = createClerk();
  const host = document.createElement('div');
  host.innerHTML = `<clerk-ui-provider>${html}</clerk-ui-provider>`;
  document.body.appendChild(host);
  added.push(host);
  const provider = host.querySelector('clerk-ui-provider');
  const switcher = host.querySelector('clerk-switcher');
  if (!provider || !switcher) {
    throw new Error('Expected a provider and a switcher.');
  }
  provider.clerk = clerk;
  await load();
  const button = await within(switcher).findByRole('button', { name: trigger });
  return { switcher, button };
}

describe('<clerk-switcher> attributes', () => {
  it('renders the props its attributes describe', async () => {
    const { button } = await render('<clerk-switcher show-trigger-label="false"></clerk-switcher>');

    expect(within(button).queryByText('Alice Smith')).not.toBeInTheDocument();
  });

  it('renders a changed attribute without remounting', async () => {
    const { switcher, button } = await render('<clerk-switcher></clerk-switcher>');
    expect(within(button).getByText('Alice Smith')).toBeInTheDocument();

    switcher.setAttribute('show-trigger-label', 'false');

    await waitFor(() => expect(within(button).queryByText('Alice Smith')).not.toBeInTheDocument());
    expect(within(switcher).getByRole('button', { name: trigger })).toBe(button);
  });

  it('renders the default again once an attribute is removed', async () => {
    const { switcher, button } = await render('<clerk-switcher show-trigger-label="false"></clerk-switcher>');

    switcher.removeAttribute('show-trigger-label');

    await waitFor(() => expect(within(button).getByText('Alice Smith')).toBeInTheDocument());
  });

  it('lets props set in JavaScript win over attributes', async () => {
    const { switcher, button } = await render('<clerk-switcher show-trigger-label="false"></clerk-switcher>');

    switcher.props = { showTriggerLabel: true };

    await waitFor(() => expect(within(button).getByText('Alice Smith')).toBeInTheDocument());
  });
});
