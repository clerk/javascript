import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';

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

function reportedErrors(act: () => void) {
  const errors: unknown[] = [];
  const onError = (event: ErrorEvent) => {
    event.preventDefault();
    errors.push(event.error);
  };
  window.addEventListener('error', onError);
  act();
  window.removeEventListener('error', onError);
  return errors;
}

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

  it('keeps what it rendered when it moves under the same provider', async () => {
    const { clerk, load } = setup();
    const provider = createProvider();
    provider.clerk = clerk;
    await load();
    const first = document.createElement('section');
    const second = document.createElement('section');
    provider.append(first, second);
    const switcher = createSwitcher(first);
    const button = await within(switcher).findByRole('button', { name: trigger });

    second.appendChild(switcher);
    await Promise.resolve();

    expect(within(second).getByRole('button', { name: trigger })).toBe(button);
    await userEvent.setup().click(button);
    expect(await screen.findByRole('dialog', { name: 'Account' })).toBeInTheDocument();
  });

  it('keeps what it rendered when it moves with moveBefore', async () => {
    const { clerk, load } = setup();
    const provider = createProvider();
    provider.clerk = clerk;
    await load();
    const first = document.createElement('section');
    const second = document.createElement('section');
    provider.append(first, second);
    const switcher = createSwitcher(first);
    const button = await within(switcher).findByRole('button', { name: trigger });

    second.moveBefore(switcher, null);
    await Promise.resolve();

    expect(within(second).getByRole('button', { name: trigger })).toBe(button);
  });

  it('keeps what its switchers rendered when the provider moves', async () => {
    const { clerk, load } = setup();
    const first = document.createElement('section');
    const second = document.createElement('section');
    document.body.append(first, second);
    added.push(first, second);
    const provider = createProvider(first);
    provider.clerk = clerk;
    await load();
    const switcher = createSwitcher(provider);
    const button = await within(switcher).findByRole('button', { name: trigger });

    second.appendChild(provider);
    await Promise.resolve();

    expect(within(second).getByRole('button', { name: trigger })).toBe(button);
  });

  it('renders with the new provider when it moves to another one', async () => {
    const { clerk, load } = setup();
    const english = createProvider();
    const german = createProvider();
    english.clerk = clerk;
    german.clerk = clerk;
    german.options = { localization: { messages: { userButton: { trigger: { open: 'Konto von {name}' } } } } };
    await load();
    const switcher = createSwitcher(english);
    await within(switcher).findByRole('button', { name: trigger });

    german.appendChild(switcher);

    expect(await within(switcher).findByRole('button', { name: 'Konto von Alice Smith' })).toBeInTheDocument();
    expect(within(switcher).queryByRole('button', { name: trigger })).not.toBeInTheDocument();
  });

  it('removes what it rendered once it is removed', async () => {
    const { clerk, load } = setup();
    const provider = createProvider();
    provider.clerk = clerk;
    await load();
    const switcher = createSwitcher(provider);
    await within(switcher).findByRole('button', { name: trigger });

    switcher.remove();

    await waitFor(() => expect(switcher).toBeEmptyDOMElement());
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

    await waitFor(() => expect(switcher).toBeEmptyDOMElement());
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

  it('renders an element the host puts in content its component renders outside the provider, such as a modal', async () => {
    await page.viewport(1280, 800);
    onTestFinished(() => page.viewport(414, 896));
    const { clerk, load } = setup();
    const provider = createProvider();
    provider.options = {
      experimental: { newProfiles: true },
      profile: {
        userProfileProps: {
          pageOrder: ['team', 'account'],
          customPages: [
            {
              label: 'Team',
              path: 'team',
              content: { mount: el => el.appendChild(document.createElement('clerk-switcher')) },
            },
          ],
        },
      },
    };
    provider.clerk = clerk;
    await load();
    const switcher = createSwitcher(provider, { mode: 'user' });
    const user = userEvent.setup();

    await user.click(await within(switcher).findByRole('button', { name: trigger }));
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    const team = await screen.findByRole('tabpanel', { name: 'Team' });

    expect(provider.contains(team)).toBe(false);
    const nested = team.querySelector('clerk-switcher');
    expect(await within(team).findByRole('button', { name: trigger })).toBeInTheDocument();

    await user.keyboard('{Escape}');

    await waitFor(() => expect(nested).toBeEmptyDOMElement());
  });

  it("renders an element the host puts in a modal inside the modal's portal, with the modal's React context", async () => {
    await page.viewport(1280, 800);
    onTestFinished(() => page.viewport(414, 896));
    const { clerk, load } = setup();
    const provider = createProvider();
    provider.options = {
      experimental: { newProfiles: true },
      profile: {
        userProfileProps: {
          pageOrder: ['team', 'account'],
          customPages: [
            {
              label: 'Team',
              path: 'team',
              content: { mount: el => el.appendChild(document.createElement('clerk-switcher')) },
            },
          ],
        },
      },
    };
    provider.clerk = clerk;
    await load();
    const switcher = createSwitcher(provider, { mode: 'user' });
    const user = userEvent.setup();
    await user.click(await within(switcher).findByRole('button', { name: trigger }));
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    const team = await screen.findByRole('tabpanel', { name: 'Team' });
    await user.click(await within(team).findByRole('button', { name: trigger }));
    const popup = await screen.findByRole('dialog', { name: 'Account' });
    const modal = screen.getByRole('dialog', { name: 'User profile' });
    const modalPortal = modal.closest('[data-floating-ui-portal]');
    expect(modalPortal).toContainElement(popup);
  });

  it('hides a switcher while it has the hidden attribute', async () => {
    const { clerk, load } = setup();
    const provider = createProvider();
    const switcher = createSwitcher(provider);
    provider.clerk = clerk;
    await load();
    const button = await within(switcher).findByRole('button', { name: trigger });

    switcher.hidden = true;
    expect(button.checkVisibility()).toBe(false);

    switcher.hidden = false;
    expect(button.checkVisibility()).toBe(true);
  });

  it('hides everything in a provider while it has the hidden attribute', async () => {
    const { clerk, load } = setup();
    const provider = createProvider();
    const switcher = createSwitcher(provider);
    provider.clerk = clerk;
    await load();
    const button = await within(switcher).findByRole('button', { name: trigger });

    provider.hidden = true;

    expect(button.checkVisibility()).toBe(false);
  });

  it('lets page CSS set how the elements display', () => {
    const style = document.createElement('style');
    style.textContent = 'clerk-ui-provider, clerk-switcher { display: block; }';
    document.head.append(style);
    onTestFinished(() => style.remove());
    const provider = createProvider();
    const switcher = createSwitcher(provider);

    expect(getComputedStyle(provider).display).toBe('block');
    expect(getComputedStyle(switcher).display).toBe('block');
  });

  it('reports a switcher outside a provider', () => {
    const errors = reportedErrors(() => added.push(createSwitcher(document.body)));

    expect(errors).toEqual([new Error('<clerk-switcher> must be inside <clerk-ui-provider>.')]);
  });

  it('reports a switcher its provider does not answer, as one from another copy of the elements would not', () => {
    const provider = createProvider();
    const otherCopy = document.createElement('div');
    otherCopy.addEventListener('context-request', event => event.stopImmediatePropagation());
    provider.appendChild(otherCopy);

    const errors = reportedErrors(() => createSwitcher(otherCopy));

    expect(errors).toEqual([
      new Error(
        '<clerk-switcher> is inside a <clerk-ui-provider> from another copy of @clerk/mosaic. Load one copy on the page.',
      ),
    ]);
  });
});
