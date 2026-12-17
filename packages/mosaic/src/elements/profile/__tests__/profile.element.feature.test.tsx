import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiMembership, fapiOrganization, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { createClerk } from '../../../__tests__/feature/render';
import { defineElements } from '../..';

const acme = fapiOrganization({ id: 'org_1', name: 'Acme' });
const added: Element[] = [];

beforeAll(async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', false);
  await page.viewport(1280, 800);
  defineElements();
});

afterAll(async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
  await page.viewport(414, 896);
});

afterEach(() => {
  added.splice(0).forEach(element => element.remove());
});

async function render(html: string) {
  const memberships = [fapiMembership(acme)];
  const user = fapiUser({ id: 'user_1', organization_memberships: memberships });
  serveFapi({
    client: fapiClient([fapiSession({ id: 'sess_1', user, last_active_organization_id: acme.id })]),
    memberships,
  });
  const { clerk, load } = createClerk();
  const host = document.createElement('div');
  host.innerHTML = `<clerk-ui-provider>${html}</clerk-ui-provider>`;
  const provider = host.querySelector('clerk-ui-provider');
  const profile = host.querySelector('clerk-profile');
  if (!provider || !profile) {
    throw new Error('Expected a provider and a profile.');
  }
  provider.clerk = clerk;
  return { profile, show: () => attach(host, load) };
}

async function attach(host: HTMLElement, load: () => Promise<void>) {
  document.body.appendChild(host);
  added.push(host);
  await load();
}

function tabNames() {
  return screen.getAllByRole('tab').map(tab => tab.textContent);
}

describe('<clerk-profile>', () => {
  it('renders the mode its attribute names', async () => {
    const { show } = await render('<clerk-profile mode="user" routing="virtual"></clerk-profile>');
    await show();

    await waitFor(() => expect(tabNames()).toEqual(['Account', 'Security']));
  });

  it('renders custom pages the host mounts, in their order', async () => {
    const { profile, show } = await render('<clerk-profile mode="user" routing="virtual"></clerk-profile>');
    profile.props = {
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
    };
    await show();

    expect(await screen.findByRole('tab', { name: 'Terms' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Terms body')).toBeVisible();
  });

  it('renders organization pages the host mounts, and hands them back once removed', async () => {
    const unmount = vi.fn();
    const { profile, show } = await render('<clerk-profile routing="virtual"></clerk-profile>');
    profile.props = {
      organizationProfileProps: {
        customPages: [
          {
            label: 'Billing docs',
            path: 'billing-docs',
            content: {
              mount: el => {
                el.textContent = 'Billing body';
              },
              unmount,
            },
          },
        ],
      },
    };
    await show();

    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Billing docs' }));
    const body = await screen.findByText('Billing body');
    expect(body).toBeVisible();

    profile.remove();
    await waitFor(() => expect(unmount).toHaveBeenCalledWith(body));
  });
});
