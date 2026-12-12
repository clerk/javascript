import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { page } from 'vitest/browser';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiEmailAddress, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { createClerk } from '../../../__tests__/feature/render';
import { switcherDefinition } from '../../switcher/switcher.definition';
import type { UIRoot, UIRootOptions } from '../root';
import { createUIRoot } from '../root';

const alice = fapiUser({
  id: 'user_1',
  first_name: 'Alice',
  last_name: 'Smith',
  email_addresses: [fapiEmailAddress({ id: 'idn_alice', email_address: 'alice@example.com' })],
});

const trigger = 'Open account menu for Alice Smith';
const roots: UIRoot[] = [];
const nodes: HTMLElement[] = [];

beforeAll(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', false);
});

afterAll(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
});

afterEach(() => {
  roots.splice(0).forEach(root => root.destroy());
  nodes.splice(0).forEach(node => node.remove());
});

function setup(options: Omit<UIRootOptions, 'clerk'> = {}) {
  serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user: alice })]) });
  const { clerk, load } = createClerk();
  const root = createUIRoot({ clerk, ...options });
  roots.push(root);
  return { root, load };
}

const termsFirst: UIRootOptions['profile'] = {
  userProfileProps: {
    pageOrder: ['terms', 'account'],
    customPages: [
      {
        label: 'Terms',
        path: 'terms',
        content: {
          mount: el => {
            el.textContent = 'Terms body';
          },
        },
      },
    ],
  },
};

async function openSettings(node: HTMLElement) {
  const user = userEvent.setup();
  await user.click(await within(node).findByRole('button', { name: trigger }));
  await user.click(await screen.findByRole('button', { name: 'Settings' }));
}

function createNode() {
  const node = document.createElement('div');
  document.body.appendChild(node);
  nodes.push(node);
  return node;
}

describe('createUIRoot', () => {
  it('renders a component mounted before Clerk loads, with its popups', async () => {
    const { root, load } = setup();
    const node = createNode();

    root.mount(node, switcherDefinition, {});
    await load();

    const button = await within(node).findByRole('button', { name: trigger });
    await userEvent.setup().click(button);
    expect(await screen.findByRole('dialog', { name: 'Account' })).toBeInTheDocument();
  });

  it('renders the fallback until Clerk loads', async () => {
    const { root, load } = setup();
    const node = createNode();

    const unmountFallback = vi.fn();
    root.mount(node, switcherDefinition, {
      fallback: {
        mount: el => {
          el.textContent = 'Waiting for Clerk';
        },
        unmount: unmountFallback,
      },
    });
    await within(node).findByText('Waiting for Clerk');
    await load();

    expect(await within(node).findByRole('button', { name: trigger })).toBeInTheDocument();
    expect(within(node).queryByText('Waiting for Clerk')).not.toBeInTheDocument();
    expect(unmountFallback).toHaveBeenCalledTimes(1);
  });

  it('renders profile pages the host mounts, in their order', async () => {
    await page.viewport(1280, 800);
    onTestFinished(() => page.viewport(414, 896));
    const { root, load } = setup({ experimental: { newProfiles: true }, profile: termsFirst });
    const node = createNode();
    await load();

    root.mount(node, switcherDefinition, { mode: 'user' });
    await openSettings(node);

    expect(await screen.findByRole('tab', { name: 'Terms' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Terms body')).toBeVisible();
  });

  it('renders the options the root is updated with', async () => {
    await page.viewport(1280, 800);
    onTestFinished(() => page.viewport(414, 896));
    const { root, load } = setup({ experimental: { newProfiles: true } });
    const node = createNode();
    await load();

    root.mount(node, switcherDefinition, { mode: 'user' });
    root.update({ experimental: { newProfiles: true }, profile: termsFirst });
    await openSettings(node);

    expect(await screen.findByRole('tab', { name: 'Terms' })).toHaveAttribute('aria-selected', 'true');
  });

  it('renders the props it is updated with', async () => {
    const { root, load } = setup();
    const node = createNode();
    await load();

    const switcher = root.mount(node, switcherDefinition, { showTriggerLabel: true });
    const button = await within(node).findByRole('button', { name: trigger });
    expect(within(button).getByText('Alice Smith')).toBeInTheDocument();

    switcher.update({ showTriggerLabel: false });
    await waitFor(() => expect(within(button).queryByText('Alice Smith')).not.toBeInTheDocument());
  });

  it('renders menu item icons the host mounts, and hands them back on unmount', async () => {
    const { root, load } = setup();
    const node = createNode();
    const onClick = vi.fn();
    const mountIcon = vi.fn((el: HTMLDivElement) => {
      el.textContent = 'support icon';
    });
    const unmountIcon = vi.fn();
    await load();

    const switcher = root.mount(node, switcherDefinition, {
      customMenuItems: [
        { id: 'support', label: 'Contact support', onClick, icon: { mount: mountIcon, unmount: unmountIcon } },
      ],
    });
    const user = userEvent.setup();
    await user.click(await within(node).findByRole('button', { name: trigger }));
    const row = await screen.findByRole('button', { name: /Contact support/ });

    expect(within(row).getByText('support icon')).toBeInTheDocument();
    await user.click(row);
    expect(onClick).toHaveBeenCalledTimes(1);

    switcher.unmount();
    expect(unmountIcon).toHaveBeenCalledWith(mountIcon.mock.calls[0]?.[0]);
  });

  it('empties the node as soon as it unmounts, and keeps the other mounts', async () => {
    const { root, load } = setup();
    const first = createNode();
    const second = createNode();
    await load();

    const switcher = root.mount(first, switcherDefinition, {});
    root.mount(second, switcherDefinition, {});
    await within(first).findByRole('button', { name: trigger });
    await within(second).findByRole('button', { name: trigger });

    switcher.unmount();

    expect(first).toBeEmptyDOMElement();
    expect(within(second).getByRole('button', { name: trigger })).toBeInTheDocument();
  });

  it('removes everything it rendered when destroyed', async () => {
    const node = createNode();
    const before = [...document.body.children];
    const { root, load } = setup();
    await load();

    root.mount(node, switcherDefinition, {});
    await within(node).findByRole('button', { name: trigger });
    root.destroy();

    expect(node).toBeEmptyDOMElement();
    expect([...document.body.children]).toEqual(before);
  });
});
