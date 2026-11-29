import type { Clerk } from '@clerk/shared/types';
import { lazy, Suspense, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { bindCreateFixtures } from '@/test/create-fixtures';

import type { ComponentControls } from '../Components';
import type { ClerkComponentName } from '../lazyModules/components';

const chunks = vi.hoisted(() => {
  let deferreds = new Map<string, { promise: Promise<void>; resolve: () => void }>();
  const get = (name: string) => {
    let deferred = deferreds.get(name);
    if (!deferred) {
      let resolve!: () => void;
      const promise = new Promise<void>(r => (resolve = r));
      deferred = { promise, resolve };
      deferreds.set(name, deferred);
    }
    return deferred;
  };
  let offline = new Set<string>();
  let requests = new Map<string, number>();
  return {
    reset: () => {
      deferreds = new Map();
      offline = new Set();
      requests = new Map();
    },
    resolve: (name: string) => get(name).resolve(),
    goOffline: (name: string) => offline.add(name),
    goOnline: (name: string) => offline.delete(name),
    requests: (name: string) => requests.get(name) ?? 0,
    module: async (name: string, exportNames: string[]) => {
      requests.set(name, (requests.get(name) ?? 0) + 1);
      if (offline.has(name)) {
        throw new Error(`${name} chunk failed`);
      }
      await get(name).promise;
      const { createElement } = await import('react');
      return Object.fromEntries(
        exportNames.map(exportName => [
          exportName,
          () => createElement('button', { type: 'button' }, `clerk:${exportName}`),
        ]),
      );
    },
  };
});

const { createFixtures } = bindCreateFixtures('SignIn');

const HOST_STAMP_EXPIRY_MS = 600;
const HOST_RESOLVES_AFTER_OPERATION_MS = 150;
const RETRY_WINDOW_MS = 1000;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const until = async (condition: () => boolean, timeout = 3000) => {
  const start = performance.now();
  while (!condition()) {
    if (performance.now() - start > timeout) {
      throw new Error('Timed out waiting for condition');
    }
    await sleep(5);
  }
};

const Pending = lazy(() => new Promise<never>(() => {}));

const cleanups: (() => void)[] = [];

function mountHost() {
  let resolveData!: () => void;
  const data = new Promise<void>(resolve => (resolveData = resolve));
  const host = { committedAt: undefined as number | undefined, resolve: resolveData };

  function CommitMarker() {
    useLayoutEffect(() => {
      host.committedAt = performance.now();
    }, []);
    return <span>host content</span>;
  }

  const HostPage = lazy(() => data.then(() => ({ default: HostPageContent })));

  function HostPageContent() {
    return (
      <>
        <CommitMarker />
        <Suspense fallback={<i>host section fallback</i>}>
          <Pending />
        </Suspense>
      </>
    );
  }

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  cleanups.push(() => root.unmount());
  root.render(
    <Suspense fallback={<i>host fallback</i>}>
      <HostPage />
    </Suspense>,
  );
  return host;
}

async function measureHostRetryDelay(
  operation: () => Promise<unknown> | void,
  resolveAfterOperationMs = HOST_RESOLVES_AFTER_OPERATION_MS,
) {
  const host = mountHost();
  await sleep(HOST_STAMP_EXPIRY_MS);
  await operation();
  await sleep(resolveAfterOperationMs);
  const resolvedAt = performance.now();
  host.resolve();
  await until(() => host.committedAt !== undefined);
  return host.committedAt! - resolvedAt;
}

async function startClerkUI(configure: Parameters<typeof createFixtures>[0] = () => {}) {
  const { fixtures } = await createFixtures(configure);
  fixtures.clerk.apiKeys.getAll = vi.fn().mockResolvedValue({ data: [], total_count: 0 });
  const { mountComponentRenderer } = await import('../Components');
  return mountComponentRenderer(
    () => fixtures.clerk as unknown as Clerk,
    () => fixtures.environment,
    {},
    { import: vi.fn(() => Promise.resolve(undefined)) },
  );
}

const rendered = (texts: string[]) => () => texts.every(text => document.body.textContent?.includes(text));

let previousActEnvironment: unknown;

beforeAll(() => {
  previousActEnvironment = (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = false;
});

afterAll(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
});

beforeEach(() => {
  vi.resetModules();
  chunks.reset();
  vi.doMock('../components/UserAvatar', () => chunks.module('UserAvatar', ['UserAvatar']));
  vi.doMock('../components/SignIn', () => chunks.module('SignIn', ['SignIn', 'SignInModal']));
  vi.doMock('../components/SignUp', () => chunks.module('SignUp', ['SignUp', 'SignUpModal']));
  vi.doMock('../components/Waitlist', () => chunks.module('Waitlist', ['Waitlist', 'WaitlistModal']));
  vi.doMock('../components/BlankCaptchaModal', () => chunks.module('BlankCaptchaModal', ['BlankCaptchaModal']));
  vi.doMock('../components/ProtectCheckModal', () => chunks.module('ProtectCheckModal', ['ProtectCheckModal']));
  vi.doMock('../components/UserVerification', () =>
    chunks.module('UserVerification', ['UserVerification', 'UserVerificationModal']),
  );
  vi.doMock('../components/Checkout', () => chunks.module('Checkout', ['Checkout']));
  vi.doMock('../components/ImpersonationFab', () => chunks.module('ImpersonationFab', ['ImpersonationFab']));
  vi.doMock('../components/prefetch-organization-list', () =>
    chunks.module('OrganizationSwitcherPrefetch', ['OrganizationSwitcherPrefetch']),
  );
});

afterEach(() => {
  cleanups.splice(0).forEach(cleanup => cleanup());
  document.body.innerHTML = '';
  document.body.removeAttribute('style');
});

type Operation = {
  name: string;
  preloadHint?: ClerkComponentName;
  run: (controls: ComponentControls) => void;
  coldChunks: string[];
  rendered: string[];
};

const mountUserAvatar = (controls: ComponentControls) => {
  const node = document.createElement('div');
  document.body.appendChild(node);
  controls.mountComponent({ name: 'UserAvatar', appearanceKey: 'userAvatar', node, props: {} });
};

const operations: Operation[] = [
  {
    name: 'mountComponent with a chunk still loading',
    run: mountUserAvatar,
    coldChunks: ['UserAvatar'],
    rendered: ['clerk:UserAvatar'],
  },
  {
    name: 'mountComponent with a preloaded chunk',
    preloadHint: 'UserAvatar',
    run: mountUserAvatar,
    coldChunks: [],
    rendered: ['clerk:UserAvatar'],
  },
  {
    name: 'openModal',
    preloadHint: 'SignIn',
    run: controls => controls.openModal('signIn', {}),
    coldChunks: ['SignUp', 'Waitlist'],
    rendered: ['clerk:SignInModal', 'clerk:SignUpModal', 'clerk:WaitlistModal'],
  },
  {
    name: 'openDrawer',
    run: controls => controls.openDrawer('checkout', { planId: 'plan_1', planPeriod: 'month' }),
    coldChunks: ['Checkout'],
    rendered: ['clerk:Checkout'],
  },
  {
    name: 'prefetch',
    run: controls => controls.prefetch('organizationSwitcher'),
    coldChunks: ['OrganizationSwitcherPrefetch'],
    rendered: ['clerk:OrganizationSwitcherPrefetch'],
  },
  {
    name: 'mountImpersonationFab',
    run: controls => controls.mountImpersonationFab(),
    coldChunks: ['ImpersonationFab'],
    rendered: ['clerk:ImpersonationFab'],
  },
];

describe('host Suspense retries while Clerk UI loads', () => {
  it('are delayed by a fallback another root commits', async () => {
    const { createRoot: clerkCreateRoot } = await import('../lazyModules/common');

    const delay = await measureHostRetryDelay(() => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = clerkCreateRoot(container);
      cleanups.push(() => root.unmount());
      root.render(
        <Suspense fallback={null}>
          <Pending />
        </Suspense>,
      );
    }, 20);

    expect(delay).toBeGreaterThan(100);
  });

  it('are not delayed by Clerk UI starting', async () => {
    const renderer = await startClerkUI();

    const delay = await measureHostRetryDelay(() => renderer.ensureMounted());

    expect(delay).toBeLessThan(100);
  });

  it.each(operations)('are not delayed by $name', async operation => {
    const renderer = await startClerkUI();
    await renderer.ensureMounted(operation.preloadHint ? { preloadHint: operation.preloadHint } : undefined);
    if (operation.preloadHint) {
      chunks.resolve(operation.preloadHint);
    }

    const delay = await measureHostRetryDelay(async () => {
      operation.run(await renderer.ensureMounted());
    });
    operation.coldChunks.forEach(chunks.resolve);
    await until(rendered(operation.rendered));

    expect(delay).toBeLessThan(100);
  });

  it('are not delayed by mounting APIKeys', async () => {
    const renderer = await startClerkUI(f => {
      f.withUser({ email_addresses: ['test@clerk.com'] });
    });
    await renderer.ensureMounted();
    const { preloadComponent } = await import('../lazyModules/components');
    await preloadComponent('APIKeys');
    const node = document.createElement('div');
    document.body.appendChild(node);

    const delay = await measureHostRetryDelay(async () => {
      (await renderer.ensureMounted()).mountComponent({ name: 'APIKeys', appearanceKey: 'apiKeys', node, props: {} });
    });
    await until(() => node.childElementCount > 0);

    expect(delay).toBeLessThan(100);
  });
});

describe('Clerk UI modals', () => {
  it('show the modal while the components it renders are still loading', async () => {
    const renderer = await startClerkUI();
    const controls = await renderer.ensureMounted({ preloadHint: 'SignIn' });
    chunks.resolve('SignIn');

    controls.openModal('signIn', {});
    await until(rendered(['clerk:SignInModal']));

    expect(document.querySelector('.cl-modalBackdrop')).not.toBeNull();
    expect(document.body.textContent).not.toContain('clerk:SignUpModal');

    chunks.resolve('SignUp');
    chunks.resolve('Waitlist');
    await until(rendered(['clerk:SignUpModal', 'clerk:WaitlistModal']));
  });

  it('retry a component that failed to load when the modal opens again', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const renderer = await startClerkUI();
    const controls = await renderer.ensureMounted({ preloadHint: 'SignIn' });
    chunks.resolve('SignIn');
    chunks.resolve('SignUp');
    chunks.resolve('Waitlist');
    chunks.goOffline('Waitlist');

    controls.openModal('signIn', {});
    await until(() => consoleError.mock.calls.length > 0);
    await until(rendered(['clerk:SignInModal', 'clerk:SignUpModal']));
    expect(document.body.textContent).not.toContain('clerk:WaitlistModal');

    chunks.goOnline('Waitlist');
    (await renderer.ensureMounted({ preloadHint: 'SignIn' })).openModal('signIn', {});

    await until(rendered(['clerk:WaitlistModal']));
    consoleError.mockRestore();
  });

  it.each(['preloaded', 'still loading'])('focus the modal component when its chunk is %s', async chunkState => {
    const renderer = await startClerkUI();
    const controls = await renderer.ensureMounted({ preloadHint: 'SignIn' });
    if (chunkState === 'preloaded') {
      chunks.resolve('SignIn');
      const { preloadComponent } = await import('../lazyModules/components');
      await preloadComponent('SignIn');
    }

    controls.openModal('signIn', {});
    await sleep(50);
    chunks.resolve('SignIn');
    await until(rendered(['clerk:SignInModal']));

    await until(() => document.activeElement?.matches('button') === true);
    expect(document.activeElement?.textContent).toBe('clerk:SignInModal');
  });

  it('load a component after a brief outage without opening the modal again', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const renderer = await startClerkUI();
    const controls = await renderer.ensureMounted();
    chunks.goOffline('SignIn');
    chunks.resolve('SignIn');

    controls.openModal('signIn', {});
    setTimeout(() => chunks.goOnline('SignIn'), 50);

    await until(rendered(['clerk:SignInModal']));
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('load a component once the network is back after it failed repeatedly', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const renderer = await startClerkUI();
    const controls = await renderer.ensureMounted();
    chunks.goOffline('SignIn');
    chunks.resolve('SignIn');

    for (let failures = 1; failures <= 3; failures++) {
      controls.openModal('signIn', {});
      await until(() => consoleError.mock.calls.length >= failures);
    }
    chunks.goOnline('SignIn');
    controls.openModal('signIn', {});

    await until(rendered(['clerk:SignInModal']));
    consoleError.mockRestore();
  });

  it.each([
    { modal: 'blankCaptcha', chunk: 'BlankCaptchaModal' },
    { modal: 'protectCheck', chunk: 'ProtectCheckModal' },
  ] as const)('leave the page usable when the $chunk chunk fails to load', async ({ modal, chunk }) => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const page = document.createElement('main');
    document.body.appendChild(page);
    const renderer = await startClerkUI();
    const controls = await renderer.ensureMounted();
    chunks.goOffline(chunk);

    controls.openModal(modal, {} as any);
    await until(() => consoleError.mock.calls.length > 0);

    expect(document.querySelector('.cl-modalBackdrop')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(page.hasAttribute('inert')).toBe(false);
    expect(page.getAttribute('aria-hidden')).toBeNull();

    chunks.goOnline(chunk);
    chunks.resolve(chunk);
    (await renderer.ensureMounted()).openModal(modal, {} as any);

    await until(rendered([`clerk:${chunk}`]));
    expect(document.querySelector('.cl-modalBackdrop')).not.toBeNull();
    consoleError.mockRestore();
  });

  it('load the components a modal renders at the same time as its own', async () => {
    const renderer = await startClerkUI();
    const controls = await renderer.ensureMounted();

    controls.openModal('signIn', {});

    await until(() => chunks.requests('SignUp') > 0 && chunks.requests('Waitlist') > 0);
    expect(document.body.textContent).not.toContain('clerk:SignInModal');
  });

  it('close a modal whose component failed to load instead of opening it later', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const renderer = await startClerkUI();
    const controls = await renderer.ensureMounted();
    chunks.goOffline('SignIn');
    chunks.resolve('SignIn');
    chunks.resolve('UserAvatar');

    controls.openModal('signIn', {});
    await until(() => consoleError.mock.calls.length > 0);
    chunks.goOnline('SignIn');
    mountUserAvatar(controls);
    await until(rendered(['clerk:UserAvatar']));
    await sleep(HOST_RESOLVES_AFTER_OPERATION_MS);

    expect(document.body.textContent).not.toContain('clerk:SignInModal');
    expect(document.querySelector('.cl-modalBackdrop')).toBeNull();

    controls.openModal('signIn', {});
    await until(rendered(['clerk:SignInModal']));
    consoleError.mockRestore();
  });

  it('cancel reverification when its component fails to load', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const renderer = await startClerkUI();
    const controls = await renderer.ensureMounted();
    chunks.goOffline('UserVerification');
    const afterVerificationCancelled = vi.fn();

    controls.openModal('userVerification', { afterVerification: vi.fn(), afterVerificationCancelled });

    await until(() => afterVerificationCancelled.mock.calls.length > 0);
    expect(afterVerificationCancelled).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });

  it('close a drawer whose component failed to load and leave it unloaded while closed', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const renderer = await startClerkUI();
    const controls = await renderer.ensureMounted();
    chunks.goOffline('Checkout');
    chunks.resolve('Checkout');
    chunks.resolve('UserAvatar');
    const onClose = vi.fn();

    controls.openDrawer('checkout', { planId: 'plan_1', planPeriod: 'month', onClose });
    await sleep(50);
    expect(document.querySelector('.cl-drawerBackdrop')).toBeNull();
    await until(() => onClose.mock.calls.length > 0);
    const requestsWhenClosed = chunks.requests('Checkout');
    mountUserAvatar(controls);
    await until(rendered(['clerk:UserAvatar']));
    await sleep(RETRY_WINDOW_MS);

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(chunks.requests('Checkout')).toBe(requestsWhenClosed);
    expect(document.body.textContent).not.toContain('clerk:Checkout');

    chunks.goOnline('Checkout');
    controls.openDrawer('checkout', { planId: 'plan_1', planPeriod: 'month', onClose });
    await until(rendered(['clerk:Checkout']));
    expect(document.querySelector('.cl-drawerBackdrop')).not.toBeNull();
    consoleError.mockRestore();
  });
});
