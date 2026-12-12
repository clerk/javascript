import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { serveFapi } from '../../__tests__/feature/fake-fapi';
import { fapiClient, fapiEmailAddress, fapiSession, fapiUser } from '../../__tests__/feature/fapi';
import { createClerk } from '../../__tests__/feature/render';
import type { ClerkSwitcherElement, ClerkUIProviderElement } from '..';
import { defineElements } from '..';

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

function setup() {
  serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user: alice })]) });
  return createClerk();
}

function createProvider(parent: Element = document.body) {
  const provider = document.createElement('clerk-ui-provider');
  parent.appendChild(provider);
  added.push(provider);
  return provider;
}

function createSwitcher(parent: Element, props: ClerkSwitcherElement['props'] = {}) {
  const switcher = document.createElement('clerk-switcher');
  switcher.props = props;
  parent.appendChild(switcher);
  return switcher;
}

describe('<clerk-ui-provider> and <clerk-switcher>', () => {
  it('renders a switcher once its provider gets Clerk, after both are connected', async () => {
    const { clerk, load } = setup();
    const provider = createProvider();
    const switcher = createSwitcher(provider);

    provider.clerk = clerk;
    await load();

    expect(await within(switcher).findByRole('button', { name: trigger })).toBeInTheDocument();
  });

  it('renders the props it is given without remounting', async () => {
    const { clerk, load } = setup();
    const provider = createProvider();
    provider.clerk = clerk;
    await load();
    const switcher = createSwitcher(provider, { showTriggerLabel: true });
    const button = await within(switcher).findByRole('button', { name: trigger });
    expect(within(button).getByText('Alice Smith')).toBeInTheDocument();

    switcher.props = { showTriggerLabel: false };

    await waitFor(() => expect(within(button).queryByText('Alice Smith')).not.toBeInTheDocument());
    expect(within(switcher).getByRole('button', { name: trigger })).toBe(button);
  });

  it('renders the provider options it is given', async () => {
    const { clerk, load } = setup();
    const provider = createProvider();
    provider.clerk = clerk;
    await load();
    const switcher = createSwitcher(provider);
    await within(switcher).findByRole('button', { name: trigger });

    provider.options = { localization: { messages: { userButton: { trigger: { open: 'Konto von {name}' } } } } };

    expect(await within(switcher).findByRole('button', { name: 'Konto von Alice Smith' })).toBeInTheDocument();
  });

  it('renders again after it moves, once', async () => {
    const { clerk, load } = setup();
    const provider = createProvider();
    provider.clerk = clerk;
    await load();
    const first = document.createElement('section');
    const second = document.createElement('section');
    provider.append(first, second);
    const switcher = createSwitcher(first);
    await within(switcher).findByRole('button', { name: trigger });

    second.appendChild(switcher);

    expect(await within(second).findAllByRole('button', { name: trigger })).toHaveLength(1);
    await userEvent.setup().click(within(second).getByRole('button', { name: trigger }));
    expect(await screen.findByRole('dialog', { name: 'Account' })).toBeInTheDocument();
  });

  it('removes every switcher and the root when the provider is removed', async () => {
    const before = [...document.body.children];
    const { clerk, load } = setup();
    const provider = createProvider();
    provider.clerk = clerk;
    await load();
    const switcher = createSwitcher(provider);
    await within(switcher).findByRole('button', { name: trigger });

    provider.remove();

    expect(switcher).toBeEmptyDOMElement();
    expect([...document.body.children]).toEqual(before);
  });

  it('keeps a removed switcher empty when its provider starts later', async () => {
    const { clerk, load } = setup();
    const provider = createProvider();
    const kept = createSwitcher(provider);
    const removed = createSwitcher(provider);
    removed.remove();

    provider.clerk = clerk;
    await load();

    await within(kept).findByRole('button', { name: trigger });
    expect(removed).toBeEmptyDOMElement();
  });

  it('renders into the nearest provider', async () => {
    const { clerk, load } = setup();
    const outer = createProvider();
    const inner: ClerkUIProviderElement = createProvider(outer);
    inner.clerk = clerk;
    await load();

    const switcher = createSwitcher(inner);

    expect(await within(switcher).findByRole('button', { name: trigger })).toBeInTheDocument();
  });

  it('reports a switcher outside a provider', async () => {
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      event.preventDefault();
      errors.push(event.error);
    };
    window.addEventListener('error', onError);

    const switcher = createSwitcher(document.body);
    added.push(switcher);
    window.removeEventListener('error', onError);

    expect(errors).toEqual([new Error('<clerk-switcher> must be inside <clerk-ui-provider>.')]);
  });
});
