import { within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { serveFapi } from '../../__tests__/feature/fake-fapi';
import { fapiClient, fapiEmailAddress, fapiSession, fapiUser } from '../../__tests__/feature/fapi';
import { createClerk } from '../../__tests__/feature/render';
import { defineElements } from '..';

const alice = fapiUser({
  id: 'user_1',
  first_name: 'Alice',
  last_name: 'Smith',
  email_addresses: [fapiEmailAddress({ id: 'idn_alice', email_address: 'alice@example.com' })],
});

beforeAll(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', false);
});

afterAll(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
});

describe('defineElements', () => {
  it('keeps properties set before the elements are defined, and can run twice', async () => {
    serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user: alice })]) });
    const { clerk, load } = createClerk();
    const provider = document.createElement('clerk-ui-provider');
    const switcher = document.createElement('clerk-switcher');
    Reflect.set(provider, 'clerk', clerk);
    Reflect.set(switcher, 'props', { showTriggerLabel: false });
    provider.appendChild(switcher);
    document.body.appendChild(provider);

    defineElements();
    defineElements();
    await load();

    const button = await within(switcher).findByRole('button', { name: 'Open account menu for Alice Smith' });
    expect(within(button).queryByText('Alice Smith')).not.toBeInTheDocument();
    provider.remove();
  });
});
