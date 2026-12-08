import { screen, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiEnvironment, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import type { RoutingMode } from '../../../routing/use-mosaic-location';
import { UserProfile } from '../user-profile';

beforeAll(() => page.viewport(1280, 800));

function serve() {
  serveFapi({
    environment: fapiEnvironment(),
    client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) })]),
  });
}

function visit(url: string) {
  const original = window.location.href;
  window.history.replaceState(null, '', url);
  onTestFinished(() => window.history.replaceState(null, '', original));
  return window.history.length;
}

const address = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;

const selected = async (name: string) => {
  const tab = await screen.findByRole('tab', { name });
  await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'));
};

describe('UserProfile opened at a URL with a page in a hash that starts with #/', () => {
  it.each<{ routing: RoutingMode; at: string; lands: string }>([
    { routing: 'hash', at: '/user?tab=connections', lands: '/user?tab=connections&x=1#.user=security' },
    { routing: 'path', at: '/user?tab=connections', lands: '/user/security?tab=connections&x=1' },
    { routing: 'query', at: '/user?tab=connections', lands: '/user?tab=connections&x=1&.user=security' },
    { routing: 'virtual', at: '/user?tab=connections', lands: '/user?tab=connections&x=1' },
  ])(
    'shows that page and replaces the URL with its own $routing form, in the same history entry',
    async ({ routing, at, lands }) => {
      serve();
      const entries = visit(`${at}#/security?x=1`);

      await renderWithClerk(
        <UserProfile
          routing={routing}
          path='/user'
        />,
      );

      await selected('Security');
      expect(address()).toBe(lands);
      expect(window.history.length).toBe(entries);
    },
  );

  it('leaves a hash that is not a route alone, in hash routing', async () => {
    serve();
    visit('/app#accounts');

    await renderWithClerk(<UserProfile routing='hash' />);

    await selected('Account');
    expect(address()).toBe('/app#accounts');
  });

  it.each<RoutingMode>(['virtual', 'query', 'hash'])(
    'leaves the route of a host that routes in the hash alone, in %s routing on a page outside its path',
    async routing => {
      serve();
      visit('/#/settings/security');

      await renderWithClerk(<UserProfile routing={routing} />);

      await selected('Account');
      expect(address()).toBe('/#/settings/security');
    },
  );
});
