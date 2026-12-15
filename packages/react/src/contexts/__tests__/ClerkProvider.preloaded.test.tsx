import { createClerkEventBus } from '@clerk/shared/clerkEventBus';
import { act, render, screen } from '@testing-library/react';
import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClerkDegraded, ClerkFailed, ClerkLoaded, ClerkLoading } from '../../components/controlComponents';
import { useAuth } from '../../hooks';
import { ClerkProvider } from '../ClerkProvider';

vi.mock('@clerk/shared/loadClerkJsScript', () => ({
  loadClerkJSScript: vi.fn(() => new Promise<never>(() => {})),
  loadClerkUIScript: vi.fn(() => new Promise<never>(() => {})),
}));

const publishableKey = 'pk_test_Y2xlcmsuY2xlcmsuZGV2JA';

function createClerkInstance({ loaded, status }: { loaded: boolean; status?: string }) {
  const eventBus = createClerkEventBus();
  eventBus.emit('status', status ?? (loaded ? 'ready' : 'loading'));
  const client = { id: 'client_xxx' };
  const session = {
    id: 'sess_xxx',
    status: 'active',
    lastActiveToken: { jwt: { claims: {} } },
    factorVerificationAge: null,
    actor: null,
  };
  const organization = { id: 'org_xxx', slug: 'org' };
  const user = {
    id: 'user_xxx',
    organizationMemberships: [{ organization, permissions: [], role: 'org:admin' }],
  };
  const resources = { client, session, user, organization };
  return {
    loaded,
    status: status ?? (loaded ? 'ready' : 'loading'),
    client,
    session,
    user,
    organization,
    __internal_lastEmittedResources: resources,
    load: vi.fn(() => new Promise<void>(() => {})),
    on: vi.fn((...args: Parameters<typeof eventBus.on>) => eventBus.on(...args)),
    off: eventBus.off,
    addListener: vi.fn(() => () => {}),
  };
}

describe('ClerkProvider with a preloaded Clerk instance', () => {
  afterEach(() => {
    delete (globalThis as any).Clerk;
  });

  it('is loaded on the first render and renders ClerkLoaded children', () => {
    const clerk = createClerkInstance({ loaded: true });
    const renders: Array<ReturnType<typeof useAuth>> = [];

    function Probe() {
      renders.push(useAuth());
      return null;
    }

    render(
      <ClerkProvider
        publishableKey={publishableKey}
        Clerk={clerk as any}
      >
        <Probe />
        <ClerkLoading>
          <div>loading</div>
        </ClerkLoading>
        <ClerkLoaded>
          <div>loaded content</div>
        </ClerkLoaded>
      </ClerkProvider>,
    );

    expect(renders[0].isLoaded).toBe(true);
    expect(renders[0].isSignedIn).toBe(true);
    expect(renders[0].userId).toBe('user_xxx');
    expect(renders[0].orgId).toBe('org_xxx');
    expect(renders[0].orgRole).toBe('org:admin');
    expect(screen.getByText('loaded content')).toBeTruthy();
    expect(screen.queryByText('loading')).toBeNull();
    expect(clerk.load).not.toHaveBeenCalled();
    expect(clerk.on).toHaveBeenCalledWith('status', expect.any(Function), { notify: true });
  });

  it('stays loading on the first render when the instance has not loaded yet', () => {
    const clerk = createClerkInstance({ loaded: false });
    const renders: Array<ReturnType<typeof useAuth>> = [];

    function Probe() {
      renders.push(useAuth());
      return null;
    }

    render(
      <ClerkProvider
        publishableKey={publishableKey}
        Clerk={clerk as any}
      >
        <Probe />
        <ClerkLoading>
          <div>loading</div>
        </ClerkLoading>
        <ClerkLoaded>
          <div>loaded content</div>
        </ClerkLoaded>
      </ClerkProvider>,
    );

    expect(renders[0].isLoaded).toBe(false);
    expect(screen.getByText('loading')).toBeTruthy();
    expect(screen.queryByText('loaded content')).toBeNull();
  });

  it.each([
    { status: 'ready', expected: 'loaded content', absent: ['degraded content', 'failed content'] },
    { status: 'degraded', expected: 'degraded content', absent: ['failed content'] },
    { status: 'error', expected: 'failed content', absent: ['degraded content'] },
  ])(
    'hydrates server-rendered loading output before showing the preloaded $status state',
    ({ status, expected, absent }) => {
      const controls = (
        <>
          <ClerkLoading>
            <div>loading</div>
          </ClerkLoading>
          <ClerkLoaded>
            <div>loaded content</div>
          </ClerkLoaded>
          <ClerkDegraded>
            <div>degraded content</div>
          </ClerkDegraded>
          <ClerkFailed>
            <div>failed content</div>
          </ClerkFailed>
        </>
      );
      const serverHtml = renderToString(<ClerkProvider publishableKey={publishableKey}>{controls}</ClerkProvider>);
      expect(serverHtml).toContain('loading');
      expect(serverHtml).not.toContain('loaded content');

      const container = document.createElement('div');
      container.innerHTML = serverHtml;
      document.body.appendChild(container);
      const onRecoverableError = vi.fn();
      const clerk = createClerkInstance({ loaded: true, status });
      let root: ReturnType<typeof hydrateRoot> | undefined;
      try {
        act(() => {
          root = hydrateRoot(
            container,
            <ClerkProvider
              publishableKey={publishableKey}
              Clerk={clerk as any}
            >
              {controls}
            </ClerkProvider>,
            { onRecoverableError },
          );
        });

        expect(onRecoverableError).not.toHaveBeenCalled();
        expect(screen.getByText(expected)).toBeTruthy();
        expect(screen.queryByText('loading')).toBeNull();
        absent.forEach(text => expect(screen.queryByText(text)).toBeNull());
      } finally {
        act(() => root?.unmount());
        container.remove();
      }
    },
  );
});
