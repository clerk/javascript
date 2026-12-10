import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { RouterAdapter } from '../router-adapter';
import { RoutingConfigProvider } from '../router-adapter';
import { useRemoveQueryParams } from '../use-router';
import { markSettled } from '../window-location';

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  markSettled();
});
afterEach(cleanup);

function Remover({ names }: { names: string[] }) {
  const remove = useRemoveQueryParams();
  return (
    <button
      type='button'
      onClick={() => remove(names)}
    >
      Remove
    </button>
  );
}

function removeWith(names: string[], adapter?: RouterAdapter) {
  render(
    <RoutingConfigProvider adapter={adapter}>
      <Remover names={names} />
    </RoutingConfigProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
}

const addressBar = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;

describe('useRemoveQueryParams', () => {
  it('replaces the entry in the address bar, and keeps the rest of the URL, when the host has no router of its own', () => {
    window.history.replaceState(null, '', '/page?__clerk_ticket=tkt_1&plan=pro#top');
    const entries = window.history.length;

    removeWith(['__clerk_ticket', '__clerk_invitation_token']);

    expect(addressBar()).toBe('/page?plan=pro#top');
    expect(window.history.length).toBe(entries);
  });

  it('goes through the host router’s replace, from the router’s own location when that is not the address bar', () => {
    window.history.replaceState(null, '', '/page?__clerk_ticket=tkt_bar');
    const replace = vi.fn();
    const push = vi.fn();
    const readUrl = () => ({ pathname: '/sign-up', search: '?__clerk_ticket=tkt_memory&plan=pro', hash: '' });

    removeWith(['__clerk_ticket'], { replace, push, readUrl });

    expect(replace.mock.calls).toEqual([['/sign-up?plan=pro']]);
    expect(push).not.toHaveBeenCalled();
    expect(addressBar()).toBe('/page?__clerk_ticket=tkt_bar');
  });

  it('leaves every other param as it was written, a route among them', () => {
    window.history.replaceState(null, '', '/page?route=/a%20b/c%2Fd&__clerk_ticket=t&q=x+y');

    removeWith(['__clerk_ticket']);

    expect(addressBar()).toBe('/page?route=/a%20b/c%2Fd&q=x+y');
  });

  it('writes nothing when the query has none of the params', () => {
    window.history.replaceState(null, '', '/page?plan=pro%20max');
    const replace = vi.fn();

    removeWith(['__clerk_ticket'], { replace });

    expect(replace).not.toHaveBeenCalled();
  });
});
