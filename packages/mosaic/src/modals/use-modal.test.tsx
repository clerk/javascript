import { logger } from '@clerk/shared/logger';
import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import React, { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import type { MosaicProviderProps } from '../mosaic-provider';
import { MosaicProvider } from '../mosaic-provider';
import { useVirtualSegment, useVirtualWrite } from '../routing/owner-registry';
import { useRouterScope } from '../routing/use-router';
import { markSettled } from '../routing/window-location';
import { defineModalSurface } from './define-modal-surface';
import type { ModalContentProps, ModalHandle, ModalSurface, ModalSurfaces } from './modal.types';
import { ModalHost } from './modal-host';
import { useModal } from './use-modal';

beforeEach(() => markSettled());
afterEach(() => cleanup());

interface StubOptions {
  label?: string;
  page?: string;
}

function StubContent({ options }: ModalContentProps<StubOptions>) {
  return (
    <div aria-label='Stub'>
      <h2>Stub modal</h2>
      <output data-testid='options'>{JSON.stringify(options ?? null)}</output>
    </div>
  );
}

function stubSurface(id = 'stub', load = () => Promise.resolve({ default: StubContent })) {
  return defineModalSurface<StubOptions>({ id, variant: 'card', load: vi.fn(load) });
}

const flush = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

const readOptions = () => JSON.parse(screen.getByTestId('options').textContent ?? 'null');
const isShown = (heading = 'Stub modal') => screen.queryByText(heading) !== null;

function Caller<Options>({
  surface,
  onHandle,
}: {
  surface: ModalSurface<Options>;
  onHandle: (handle: ModalHandle<Options>) => void;
}) {
  onHandle(useModal(surface));
  return null;
}

function renderWithModals(
  surfaces: ModalSurfaces,
  ui: React.ReactNode,
  providerProps: Omit<MosaicProviderProps, 'children'> = {},
) {
  const wrap = (children: React.ReactNode) => (
    <MosaicProvider {...providerProps}>
      <ModalHost surfaces={surfaces}>{children}</ModalHost>
    </MosaicProvider>
  );
  const result = render(wrap(ui));
  return { ...result, rerender: (next: React.ReactNode) => result.rerender(wrap(next)) };
}

function renderCaller(surface: ModalSurface<StubOptions>, providerProps?: Omit<MosaicProviderProps, 'children'>) {
  const ref: { handle: ModalHandle<StubOptions> | undefined } = { handle: undefined };
  const result = renderWithModals(
    [surface],
    <Caller
      surface={surface}
      onHandle={h => (ref.handle = h)}
    />,
    providerProps,
  );
  return { ref, ...result };
}

class AppBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    return this.state.error ? <p>App caught: {this.state.error.message}</p> : this.props.children;
  }
}

describe('useModal', () => {
  it('opens and closes the surface', async () => {
    const { ref } = renderCaller(stubSurface());
    await flush();

    expect(isShown()).toBe(false);
    expect(screen.queryByText('Stub modal')).not.toBeInTheDocument();

    act(() => ref.handle?.open({ page: 'security' }));
    await flush();

    expect(isShown()).toBe(true);
    expect(screen.getByText('Stub modal')).toBeInTheDocument();
    expect(readOptions()).toEqual({ page: 'security' });

    act(() => ref.handle?.close());
    await flush();

    expect(isShown()).toBe(false);
    expect(screen.queryByText('Stub modal')).not.toBeInTheDocument();
  });

  it('stays open when a click moves the page and opens it there', async () => {
    const original = window.location.href;
    onTestFinished(() => window.history.replaceState(null, '', original));
    window.history.replaceState(null, '', '/page');
    const surface = stubSurface();
    function MovesAndOpens() {
      const modal = useModal(surface);
      return (
        <button
          type='button'
          onClick={() => {
            window.history.pushState(null, '', '/elsewhere');
            window.dispatchEvent(new PopStateEvent('popstate'));
            modal.open({ page: 'security' });
          }}
        >
          Move and open
        </button>
      );
    }
    const ref: { handle: ModalHandle<StubOptions> | undefined } = { handle: undefined };
    renderWithModals(
      [surface],
      <>
        <Caller
          surface={surface}
          onHandle={h => (ref.handle = h)}
        />
        <MovesAndOpens />
      </>,
    );
    act(() => ref.handle?.open());
    await flush();

    fireEvent.click(screen.getByRole('button', { name: 'Move and open', hidden: true }));
    await flush();
    expect(isShown()).toBe(true);
    expect(readOptions()).toEqual({ page: 'security' });

    act(() => {
      window.history.pushState(null, '', '/third');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    expect(isShown()).toBe(false);
  });

  it('shows the options of the last of two opens before it opens', async () => {
    const { ref } = renderCaller(stubSurface());
    await flush();

    act(() => {
      ref.handle?.open({ label: 'first' });
      ref.handle?.open({ label: 'second' });
    });
    await flush();

    expect(readOptions()).toEqual({ label: 'second' });
  });

  it('shows the options it was opened with in StrictMode', async () => {
    configure({ reactStrictMode: true });
    onTestFinished(() => configure({ reactStrictMode: false }));
    const { ref } = renderCaller(stubSurface());
    await flush();

    act(() => ref.handle?.open({ label: 'strict' }));
    await flush();

    expect(readOptions()).toEqual({ label: 'strict' });
  });

  it('closes when the host moves to another pathname, and stays open across a query change', async () => {
    const original = window.location.href;
    onTestFinished(() => window.history.replaceState(null, '', original));
    window.history.replaceState(null, '', '/page');
    const { ref } = renderCaller(stubSurface());
    act(() => ref.handle?.open());
    await flush();
    expect(isShown()).toBe(true);

    act(() => {
      window.history.pushState(null, '', '/page?tab=2');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(isShown()).toBe(true);

    act(() => {
      window.history.pushState(null, '', '/elsewhere');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    expect(isShown()).toBe(false);
  });

  it('closes through the dialog dismissal', async () => {
    const { ref } = renderCaller(stubSurface());
    await flush();
    act(() => ref.handle?.open());
    await flush();

    act(() => {
      screen.getByRole('dialog').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    await flush();

    expect(isShown()).toBe(false);
  });

  it('opens and closes each surface on its own', async () => {
    function OtherContent() {
      return <h2>Other modal</h2>;
    }
    const stub = stubSurface();
    const other = defineModalSurface<StubOptions>({
      id: 'other',
      variant: 'card',
      load: () => Promise.resolve({ default: OtherContent }),
    });
    let otherHandle: ModalHandle<StubOptions> | undefined;
    renderWithModals(
      [stub, other],
      <Caller
        surface={other}
        onHandle={h => (otherHandle = h)}
      />,
    );
    await flush();

    act(() => otherHandle?.open());
    await flush();

    expect(isShown('Other modal')).toBe(true);
    expect(isShown()).toBe(false);
    expect(screen.getByText('Other modal')).toBeInTheDocument();
    expect(screen.queryByText('Stub modal')).not.toBeInTheDocument();
  });

  it('opens one surface from the content of a surface listed before it', async () => {
    function OtherContent() {
      return <h2>Other modal</h2>;
    }
    const other = defineModalSurface<StubOptions>({
      id: 'other',
      variant: 'card',
      load: () => Promise.resolve({ default: OtherContent }),
    });
    let otherHandle: ModalHandle<StubOptions> | undefined;
    function OpenerContent() {
      otherHandle = useModal(other);
      return <h2>Opener modal</h2>;
    }
    const opener = defineModalSurface<StubOptions>({
      id: 'opener',
      variant: 'card',
      load: () => Promise.resolve({ default: OpenerContent }),
    });
    let openerHandle: ModalHandle<StubOptions> | undefined;
    renderWithModals(
      [opener, other],
      <Caller
        surface={opener}
        onHandle={h => (openerHandle = h)}
      />,
    );
    await flush();

    act(() => openerHandle?.open());
    await flush();
    act(() => otherHandle?.open());
    await flush();

    expect(screen.getByText('Other modal')).toBeInTheDocument();
  });

  it.each(['virtual', 'hash', 'query'] as const)(
    'keeps the first modal open under a second it opens, with %s routing',
    async modals => {
      window.history.replaceState(null, '', '/page');
      function OtherContent() {
        return <h2>Other modal</h2>;
      }
      const other = defineModalSurface<StubOptions>({
        id: 'other',
        variant: 'card',
        load: () => Promise.resolve({ default: OtherContent }),
      });
      let otherHandle: ModalHandle<StubOptions> | undefined;
      function OpenerContent() {
        otherHandle = useModal(other);
        return <h2>Opener modal</h2>;
      }
      const opener = defineModalSurface<StubOptions>({
        id: 'opener',
        variant: 'card',
        load: () => Promise.resolve({ default: OpenerContent }),
      });
      let openerHandle: ModalHandle<StubOptions> | undefined;
      renderWithModals(
        [opener, other],
        <Caller
          surface={opener}
          onHandle={h => (openerHandle = h)}
        />,
        { routing: { modals } },
      );
      await flush();

      act(() => openerHandle?.open());
      await flush();
      act(() => otherHandle?.open());
      await flush();

      expect(screen.getByText('Other modal')).toBeInTheDocument();
      expect(screen.getByText('Opener modal')).toBeInTheDocument();
    },
  );

  it('lets only the modal on top take a dismissal', async () => {
    function OtherContent() {
      return <h2>Other modal</h2>;
    }
    const stub = stubSurface();
    const other = defineModalSurface<StubOptions>({
      id: 'other',
      variant: 'card',
      load: () => Promise.resolve({ default: OtherContent }),
    });
    let stubHandle: ModalHandle<StubOptions> | undefined;
    let otherHandle: ModalHandle<StubOptions> | undefined;
    renderWithModals(
      [stub, other],
      <>
        <Caller
          surface={stub}
          onHandle={h => (stubHandle = h)}
        />
        <Caller
          surface={other}
          onHandle={h => (otherHandle = h)}
        />
      </>,
    );
    await flush();
    act(() => stubHandle?.open());
    await flush();
    act(() => otherHandle?.open());
    await flush();
    expect(screen.getAllByRole('dialog')).toHaveLength(2);

    act(() => {
      screen.getByText('Other modal').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    await flush();
    expect(isShown()).toBe(true);
    expect(isShown('Other modal')).toBe(true);

    act(() => {
      screen.getByText('Other modal').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    await flush();
    expect(isShown('Other modal')).toBe(false);
    expect(isShown()).toBe(true);

    act(() => {
      screen.getByText('Stub modal').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    await flush();
    expect(isShown()).toBe(false);
  });

  it('loads the content once across preloads and opens', async () => {
    const surface = stubSurface();
    const { ref } = renderCaller(surface);
    await flush();

    expect(surface.load).not.toHaveBeenCalled();

    act(() => {
      ref.handle?.preload();
      ref.handle?.preload();
    });
    await flush();
    act(() => ref.handle?.open());
    await flush();
    act(() => ref.handle?.close());
    await flush();
    act(() => ref.handle?.open());
    await flush();

    expect(surface.load).toHaveBeenCalledTimes(1);
  });

  it('renders preloaded content as soon as it opens', async () => {
    const { ref } = renderCaller(stubSurface());
    await flush();
    act(() => ref.handle?.preload());
    await flush();

    act(() => ref.handle?.open());

    expect(screen.getByText('Stub modal')).toBeInTheDocument();
  });

  it('opens nothing until the content has loaded', async () => {
    let resolveLoad: (module: { default: typeof StubContent }) => void = () => {};
    const surface = stubSurface(
      'slow',
      () =>
        new Promise<{ default: typeof StubContent }>(resolve => {
          resolveLoad = resolve;
        }),
    );
    const { ref } = renderCaller(surface);
    await flush();

    act(() => ref.handle?.open());
    await flush();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    resolveLoad({ default: StubContent });
    await flush();

    expect(screen.getByRole('dialog')).toContainElement(screen.getByText('Stub modal'));
  });

  it('forgets the previous options when opened without any', async () => {
    const { ref } = renderCaller(stubSurface());
    await flush();

    act(() => ref.handle?.open({ label: 'first' }));
    await flush();
    expect(readOptions()).toEqual({ label: 'first' });

    act(() => ref.handle?.close());
    await flush();
    act(() => ref.handle?.open());
    await flush();

    expect(readOptions()).toBeNull();
  });

  it('stays open with its options when the caller unmounts', async () => {
    const surface = stubSurface();
    const { ref, rerender } = renderCaller(surface);
    await flush();
    act(() => ref.handle?.open({ label: 'kept', page: 'account' }));
    await flush();

    rerender(null);
    await flush();

    expect(readOptions()).toEqual({ label: 'kept', page: 'account' });
  });

  it('portals into the container it was opened with', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    onTestFinished(() => container.remove());
    const { ref } = renderCaller(stubSurface());
    await flush();

    act(() => ref.handle?.open({}, { container, strategy: 'absolute' }));

    expect(container).toContainElement(await screen.findByLabelText('Stub'));
  });

  it('leaves the container behind when the next caller opens without one', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    onTestFinished(() => container.remove());
    const { ref } = renderCaller(stubSurface());
    await flush();
    act(() => ref.handle?.open({}, { container, strategy: 'absolute' }));
    await screen.findByLabelText('Stub');
    act(() => ref.handle?.close());
    await flush();

    act(() => ref.handle?.open({}));

    expect(container).not.toContainElement(await screen.findByLabelText('Stub'));
  });

  it('shows the options of the last caller to open', async () => {
    const surface = stubSurface();
    let first: ModalHandle<StubOptions> | undefined;
    let second: ModalHandle<StubOptions> | undefined;
    renderWithModals(
      [surface],
      <>
        <Caller
          surface={surface}
          onHandle={h => (first = h)}
        />
        <Caller
          surface={surface}
          onHandle={h => (second = h)}
        />
      </>,
    );
    await flush();

    act(() => first?.open({ label: 'first', page: 'one' }));
    await flush();
    act(() => second?.open({ label: 'second', page: 'two' }));
    await flush();

    expect(readOptions()).toEqual({ label: 'second', page: 'two' });
    expect(isShown()).toBe(true);
    expect(screen.getAllByText('Stub modal')).toHaveLength(1);
  });

  it('re-seeds the content when opened again while open', async () => {
    function SeededContent({ options }: ModalContentProps<StubOptions>) {
      const [page] = React.useState(options?.page);
      return <output data-testid='seeded'>{page}</output>;
    }
    const surface = stubSurface('seeded', () => Promise.resolve({ default: SeededContent }));
    const { ref } = renderCaller(surface);
    await flush();

    act(() => ref.handle?.open({ page: 'account' }));
    await flush();
    expect(screen.getByTestId('seeded')).toHaveTextContent('account');

    act(() => ref.handle?.open({ page: 'security' }));
    await flush();
    expect(screen.getByTestId('seeded')).toHaveTextContent('security');
  });

  it('shows the error inside the dialog when the content fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const surface = stubSurface('failing', () => Promise.reject(new Error('chunk failed')));
    let handle: ModalHandle<StubOptions> | undefined;
    renderWithModals(
      [surface],
      <>
        <p>App content</p>
        <Caller
          surface={surface}
          onHandle={h => (handle = h)}
        />
      </>,
    );
    await flush();

    act(() => handle?.open());
    await flush();

    expect(screen.getByText('App content')).toBeInTheDocument();
    const dialog = screen.getByRole('dialog', { name: 'Something went wrong. Please try again.' });
    expect(within(dialog).queryByRole('button')).not.toBeInTheDocument();
  });

  it('logs the error when the content fails to load', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failure = new Error('chunk failed');
    const { ref } = renderCaller(stubSurface('failing-logged', () => Promise.reject(failure)));
    await flush();

    act(() => ref.handle?.preload());
    await flush();

    expect(consoleError).toHaveBeenCalledWith(expect.any(String), failure);
  });

  it('shows the load failure in the localized copy', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { ref } = renderCaller(
      stubSurface('failing', () => Promise.reject(new Error('chunk failed'))),
      {
        localization: { overrides: { errors: { generic: 'Could not open' } } },
      },
    );
    await flush();

    act(() => ref.handle?.open());
    await flush();

    expect(screen.getByRole('dialog')).toHaveTextContent('Could not open');
  });

  it('loads the content again when reopened after a failed load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let failing = true;
    const { ref } = renderCaller(
      stubSurface('flaky-reopen', () =>
        failing ? Promise.reject(new Error('chunk failed')) : Promise.resolve({ default: StubContent }),
      ),
    );
    await flush();
    act(() => ref.handle?.open());
    await flush();
    act(() => ref.handle?.close());
    await flush();

    failing = false;
    act(() => ref.handle?.open());
    await flush();

    expect(screen.getByText('Stub modal')).toBeInTheDocument();
  });

  it('loads the content on open after a failed preload', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let failing = true;
    const { ref } = renderCaller(
      stubSurface('flaky-preload', () =>
        failing ? Promise.reject(new Error('chunk failed')) : Promise.resolve({ default: StubContent }),
      ),
    );
    await flush();

    act(() => ref.handle?.preload());
    await flush();
    failing = false;
    act(() => ref.handle?.open());
    await flush();

    expect(screen.getByText('Stub modal')).toBeInTheDocument();
  });

  it('lets an error the loaded content throws reach the app', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function BrokenContent(): React.ReactElement {
      throw new Error('profile crashed');
    }
    const surface = stubSurface('broken', () => Promise.resolve({ default: BrokenContent }));
    let handle: ModalHandle<StubOptions> | undefined;
    render(
      <AppBoundary>
        <MosaicProvider>
          <ModalHost surfaces={[surface]}>
            <Caller
              surface={surface}
              onHandle={h => (handle = h)}
            />
          </ModalHost>
        </MosaicProvider>
      </AppBoundary>,
    );
    await flush();

    act(() => handle?.open());
    await flush();

    expect(screen.getByText('App caught: profile crashed')).toBeInTheDocument();
    expect(screen.queryByText('Something went wrong. Please try again.')).not.toBeInTheDocument();
  });

  it.each(['virtual', 'hash', 'query'] as const)(
    'reads no routing state in the tree it wraps, so a suspending adapter holds up only the modals in %s mode',
    modals => {
      const suspend = (): string => {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- Suspending is React's thrown-thenable protocol; `React.use()` needs React 19.
        throw new Promise(() => {});
      };
      renderWithModals([stubSurface()], <p>The app</p>, {
        routing: { adapter: { usePathname: suspend, useSearchParams: suspend }, modals },
      });
      expect(screen.getByText('The app')).toBeInTheDocument();
    },
  );

  it('throws a clear error outside MosaicProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => renderHook(() => useModal(stubSurface()))).toThrow(/stub.*MosaicProvider/);
  });

  it('throws a clear error for a surface its host does not render', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const known = stubSurface('known');
    const unknown = stubSurface('unknown');

    expect(() =>
      renderWithModals(
        [known],
        <Caller
          surface={unknown}
          onHandle={() => undefined}
        />,
      ),
    ).toThrow(/unknown.*MosaicProvider/);
  });
});

describe('a modal surface that routes', () => {
  function Entry() {
    return <output data-testid='entry'>{JSON.stringify(useVirtualSegment('/modal/stub') ?? null)}</output>;
  }

  function routedSurface() {
    return defineModalSurface<StubOptions>({
      id: 'routed',
      variant: 'card',
      load: () => Promise.resolve({ default: StubContent }),
      path: '/modal/stub',
      initialParts: options => (options?.page ? options.page.split('/') : []),
    });
  }

  function renderRouted(surface = routedSurface()) {
    const ref: { handle: ModalHandle<StubOptions> | undefined } = { handle: undefined };
    renderWithModals(
      [surface],
      <>
        <Caller
          surface={surface}
          onHandle={h => (ref.handle = h)}
        />
        <Entry />
      </>,
    );
    return ref;
  }

  const entry = () => JSON.parse(screen.getByTestId('entry').textContent ?? 'null');

  function renderWithOutsideWrites(surface = routedSurface()) {
    const ref: { handle: ModalHandle<StubOptions> | undefined; write: ReturnType<typeof useVirtualWrite> | undefined } =
      { handle: undefined, write: undefined };
    function Outside({ onWrite }: { onWrite: (write: ReturnType<typeof useVirtualWrite>) => void }) {
      onWrite(useVirtualWrite());
      return null;
    }
    renderWithModals(
      [surface],
      <>
        <Caller
          surface={surface}
          onHandle={h => (ref.handle = h)}
        />
        <Outside onWrite={w => (ref.write = w)} />
      </>,
    );
    return ref;
  }

  it('starts fresh when an opening from outside lands during the exit of a handle opening', async () => {
    const ref = renderWithOutsideWrites();
    act(() => ref.handle?.open({ label: 'handle' }));
    await flush();

    act(() => ref.handle?.close());
    act(() => ref.write?.('/modal/stub', []));
    await flush();

    expect(readOptions()).toBeNull();
  });

  it('writes an empty entry under its base when opened with no page', async () => {
    const ref = renderRouted();

    act(() => ref.handle?.open());
    await flush();

    expect(entry()).toEqual([]);
  });

  it('writes the page it was opened at', async () => {
    const ref = renderRouted();

    act(() => ref.handle?.open({ page: 'organization/general' }));
    await flush();

    expect(entry()).toEqual(['organization', 'general']);
  });

  it('clears its entry when closed, so it reopens fresh', async () => {
    const ref = renderRouted();

    act(() => ref.handle?.open({ page: 'security' }));
    await flush();
    expect(entry()).toEqual(['security']);

    act(() => ref.handle?.close());
    await flush();
    expect(entry()).toBeNull();

    act(() => ref.handle?.open());
    await flush();
    expect(entry()).toEqual([]);
  });

  describe('with content that routes', () => {
    const pages = { account: 'account', security: 'security' } as const;

    function RoutingContent({ path }: ModalContentProps<StubOptions>) {
      const { route } = useRouterScope(pages, { routing: 'virtual', path, root: 'account' });
      return <output data-testid='route'>{route}</output>;
    }

    function routingSurface() {
      return defineModalSurface<StubOptions>({
        id: 'routing',
        variant: 'card',
        load: () => Promise.resolve({ default: RoutingContent }),
        path: '/modal/stub',
        initialParts: options => (options?.page ? options.page.split('/') : []),
      });
    }

    function keepExitPending() {
      const prototype = Element.prototype as { getAnimations?: unknown };
      const original = prototype.getAnimations;
      prototype.getAnimations = () => [{ finished: new Promise<void>(() => {}) }];
      onTestFinished(() => {
        if (original) {
          prototype.getAnimations = original;
        } else {
          delete prototype.getAnimations;
        }
      });
    }

    it.each([
      { name: 'normally', strict: false },
      { name: 'in StrictMode', strict: true },
    ])('keeps the entry cleared after close, without the content redirecting it back, $name', async ({ strict }) => {
      if (strict) {
        configure({ reactStrictMode: true });
        onTestFinished(() => configure({ reactStrictMode: false }));
      }
      const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
      const ref = renderRouted(routingSurface());

      act(() => ref.handle?.open({ page: 'security' }));
      await flush();
      expect(screen.getByTestId('route').textContent).toBe('security');

      act(() => ref.handle?.close());
      await flush();
      expect(entry()).toBeNull();
      expect(warn).not.toHaveBeenCalled();
    });

    it('keeps the entry cleared for the length of the exit transition', async () => {
      keepExitPending();
      const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
      const ref = renderRouted(routingSurface());

      act(() => ref.handle?.open({ page: 'security' }));
      await flush();
      act(() => ref.handle?.close());
      await flush();

      expect(screen.getByTestId('route')).toBeInTheDocument();
      expect(entry()).toBeNull();
      expect(warn).not.toHaveBeenCalled();
    });

    it('opens at the requested page when reopened mid-exit', async () => {
      keepExitPending();
      const ref = renderRouted(routingSurface());

      act(() => ref.handle?.open());
      await flush();
      expect(entry()).toEqual([]);
      act(() => ref.handle?.close());
      await flush();
      act(() => ref.handle?.open({ page: 'security' }));
      await flush();

      expect(entry()).toEqual(['security']);
      expect(screen.getByTestId('route').textContent).toBe('security');
    });
  });

  it('opens and closes with outside writes to its base', async () => {
    const surface = routedSurface();
    const ref: { handle: ModalHandle<StubOptions> | undefined; write: ReturnType<typeof useVirtualWrite> | undefined } =
      {
        handle: undefined,
        write: undefined,
      };
    function Outside({ onWrite }: { onWrite: (write: ReturnType<typeof useVirtualWrite>) => void }) {
      onWrite(useVirtualWrite());
      return null;
    }
    renderWithModals(
      [surface],
      <>
        <Caller
          surface={surface}
          onHandle={h => (ref.handle = h)}
        />
        <Outside onWrite={w => (ref.write = w)} />
        <Entry />
      </>,
    );
    expect(isShown()).toBe(false);

    act(() => ref.write?.('/modal/stub', ['security']));
    await flush();
    expect(isShown()).toBe(true);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    act(() => ref.write?.('/modal/stub', undefined));
    await flush();
    expect(isShown()).toBe(false);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('does not reuse the options or container of an earlier open for an opening written from outside', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    onTestFinished(() => container.remove());
    const surface = routedSurface();
    const ref: { handle: ModalHandle<StubOptions> | undefined; write: ReturnType<typeof useVirtualWrite> | undefined } =
      {
        handle: undefined,
        write: undefined,
      };
    function Outside({ onWrite }: { onWrite: (write: ReturnType<typeof useVirtualWrite>) => void }) {
      onWrite(useVirtualWrite());
      return null;
    }
    renderWithModals(
      [surface],
      <>
        <Caller
          surface={surface}
          onHandle={h => (ref.handle = h)}
        />
        <Outside onWrite={w => (ref.write = w)} />
      </>,
    );

    act(() => ref.handle?.open({ label: 'first' }, { container, strategy: 'absolute' }));
    await flush();
    expect(readOptions()).toEqual({ label: 'first' });
    expect(container).toContainElement(screen.getByLabelText('Stub'));

    act(() => ref.handle?.close());
    await flush();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    act(() => ref.write?.('/modal/stub', []));
    await flush();
    expect(readOptions()).toBeNull();
    expect(container).not.toContainElement(screen.getByLabelText('Stub'));
  });

  it('forgets a cancelled open, so an opening written from outside starts fresh', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    onTestFinished(() => container.remove());
    const surface = routedSurface();
    const ref: { handle: ModalHandle<StubOptions> | undefined; write: ReturnType<typeof useVirtualWrite> | undefined } =
      {
        handle: undefined,
        write: undefined,
      };
    function Outside({ onWrite }: { onWrite: (write: ReturnType<typeof useVirtualWrite>) => void }) {
      onWrite(useVirtualWrite());
      return null;
    }
    renderWithModals(
      [surface],
      <>
        <Caller
          surface={surface}
          onHandle={h => (ref.handle = h)}
        />
        <Outside onWrite={w => (ref.write = w)} />
      </>,
    );

    act(() => {
      ref.handle?.open({ label: 'cancelled' }, { container, strategy: 'absolute' });
      ref.handle?.close();
    });
    await flush();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    act(() => ref.write?.('/modal/stub', []));
    await flush();
    expect(readOptions()).toBeNull();
    expect(container).not.toContainElement(screen.getByLabelText('Stub'));
  });

  it('hands its base to the content', async () => {
    const surface = defineModalSurface<StubOptions>({
      id: 'based',
      variant: 'card',
      load: () =>
        Promise.resolve({
          default: ({ path }: ModalContentProps<StubOptions>) => <output data-testid='base'>{path}</output>,
        }),
      path: '/modal/based',
    });
    const ref = renderRouted(surface);

    act(() => ref.handle?.open());
    await flush();

    expect(screen.getByTestId('base').textContent).toBe('/modal/based');
  });
});

describe('a modal surface in query mode', () => {
  const pages = { account: 'account', security: 'security' } as const;

  function QueryContent({ path, routing }: ModalContentProps<StubOptions>) {
    const { route, go } = useRouterScope(pages, { routing, path, root: 'account' });
    return (
      <>
        <output data-testid='route'>{route}</output>
        <button
          type='button'
          onClick={() => go('security')}
        >
          Go to security
        </button>
      </>
    );
  }

  function querySurface() {
    return defineModalSurface<StubOptions>({
      id: 'queried',
      variant: 'card',
      load: () => Promise.resolve({ default: QueryContent }),
      path: '/modal/stub',
      initialParts: options => (options?.page ? [options.page] : []),
    });
  }

  const isRouted = () => screen.queryByTestId('route') !== null;

  beforeEach(() => window.history.replaceState(null, '', '/page?q=1'));

  it('keeps the mode it mounted with when the provider changes it, and warns', async () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    const surface = querySurface();
    const ref: { handle: ModalHandle<StubOptions> | undefined } = { handle: undefined };
    const tree = (modals: 'query' | 'hash') => (
      <MosaicProvider routing={{ modals }}>
        <ModalHost surfaces={[surface]}>
          <Caller
            surface={surface}
            onHandle={h => (ref.handle = h)}
          />
        </ModalHost>
      </MosaicProvider>
    );
    const view = render(tree('query'));
    act(() => ref.handle?.open({ page: 'security' }));
    await flush();
    expect(window.location.search).toBe('?q=1&.modal.stub=security');

    view.rerender(tree('hash'));
    await flush();
    expect(isRouted()).toBe(true);
    expect(window.location.hash).toBe('');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"routing.modals" changed'));
    warn.mockRestore();
  });

  it('hides as soon as the host leaves the page, before a slow router has removed the param', async () => {
    const replace = vi.fn<(url: string) => void>();
    const { ref } = renderCaller(querySurface(), { routing: { adapter: { replace }, modals: 'query' } });
    act(() => ref.handle?.open({ page: 'security' }));
    await flush();
    expect(screen.getByTestId('route').textContent).toBe('security');

    act(() => {
      window.history.pushState(null, '', '/elsewhere?q=1&.modal.stub=security');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    expect(replace).toHaveBeenCalledWith('/elsewhere?q=1');
    expect(window.location.search).toBe('?q=1&.modal.stub=security');
    expect(screen.queryByTestId('route')).toBeNull();
  });

  it('closes when the host moves to another pathname and carries the param along', async () => {
    const { ref } = renderCaller(querySurface(), { routing: { modals: 'query' } });
    act(() => ref.handle?.open({ page: 'security' }));
    await flush();
    expect(isRouted()).toBe(true);

    act(() => {
      window.history.pushState(null, '', '/page?q=2&.modal.stub=security');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    expect(isRouted()).toBe(true);

    act(() => {
      window.history.pushState(null, '', '/elsewhere?q=2&.modal.stub=security');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    expect(isRouted()).toBe(false);
    expect(window.location.search).toBe('?q=2');
  });

  it('stays open on Back under an adapter with only usePathname, which lags the restored param', async () => {
    const listeners = new Set<() => void>();
    const host = { pathname: '/page' };
    const usePathname = () =>
      useSyncExternalStore(
        listener => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        () => host.pathname,
      );
    const move = (pathname: string) => {
      host.pathname = pathname;
      listeners.forEach(listener => listener());
    };
    const { ref } = renderCaller(querySurface(), { routing: { adapter: { usePathname }, modals: 'query' } });
    act(() => ref.handle?.open());
    await flush();
    expect(isRouted()).toBe(true);

    act(() => {
      window.history.pushState(null, '', '/b?q=1');
      window.dispatchEvent(new PopStateEvent('popstate'));
      move('/b');
    });
    await flush();
    expect(isRouted()).toBe(false);

    act(() => {
      window.history.pushState(null, '', '/page?q=1&.modal.stub=');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    expect(isRouted()).toBe(true);

    act(() => move('/page'));
    await flush();
    expect(isRouted()).toBe(true);
    expect(window.location.search).toBe('?q=1&.modal.stub=');
  });

  it('opens with a push to its param and closes by replacing it away', async () => {
    const { ref } = renderCaller(querySurface(), { routing: { modals: 'query' } });
    const length = window.history.length;

    act(() => ref.handle?.open({ page: 'security' }));
    await flush();
    expect(isRouted()).toBe(true);
    expect(screen.getByTestId('route').textContent).toBe('security');
    expect(window.location.search).toBe('?q=1&.modal.stub=security');
    expect(window.history.length).toBe(length + 1);

    act(() => ref.handle?.close());
    await flush();
    expect(isRouted()).toBe(false);
    expect(window.location.search).toBe('?q=1');
    expect(window.history.length).toBe(length + 1);
  });

  it('routes its content in the query string', async () => {
    const { ref } = renderCaller(querySurface(), { routing: { modals: 'query' } });

    act(() => ref.handle?.open());
    await flush();
    expect(window.location.search).toBe('?q=1&.modal.stub=');
    expect(screen.getByTestId('route').textContent).toBe('account');

    act(() => screen.getByRole('button', { name: 'Go to security' }).click());
    expect(window.location.search).toBe('?q=1&.modal.stub=security');
    expect(screen.getByTestId('route').textContent).toBe('security');
  });

  it('opens from the URL and closes when the browser goes back', async () => {
    window.history.replaceState(null, '', '/page?q=1&.modal.stub=security');
    renderCaller(querySurface(), { routing: { modals: 'query' } });
    await flush();
    expect(isRouted()).toBe(true);
    expect(screen.getByTestId('route').textContent).toBe('security');

    act(() => {
      window.history.replaceState(null, '', '/page?q=1');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    expect(isRouted()).toBe(false);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('a modal surface in hash mode', () => {
  function hashSurface() {
    return defineModalSurface<StubOptions>({
      id: 'hashed',
      variant: 'card',
      load: () => Promise.resolve({ default: StubContent }),
      path: '/modal/stub',
      initialParts: options => (options?.page ? [options.page] : []),
    });
  }

  function hostStore(initial: { pathname: string; hash?: string }) {
    const listeners = new Set<() => void>();
    const subscribe = (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    };
    const host = {
      pathname: initial.pathname,
      hash: initial.hash ?? '',
      set(next: { pathname?: string; hash?: string }) {
        host.pathname = next.pathname ?? host.pathname;
        host.hash = next.hash ?? host.hash;
        listeners.forEach(listener => listener());
      },
      navigate(url: string) {
        const parsed = new URL(url, 'http://memory');
        host.set({ pathname: parsed.pathname, hash: parsed.hash.slice(1) });
      },
      usePathname: () => useSyncExternalStore(subscribe, () => host.pathname),
      useHash: () => useSyncExternalStore(subscribe, () => host.hash),
      readUrl: () => ({ pathname: host.pathname, search: '', hash: host.hash }),
    };
    return host;
  }

  beforeEach(() => window.history.replaceState(null, '', '/a'));

  it('shows the options it was opened with', async () => {
    const { ref } = renderCaller(hashSurface(), { routing: { modals: 'hash' } });
    await flush();

    act(() => ref.handle?.open({ label: 'hashed' }));
    await flush();

    expect(readOptions()).toEqual({ label: 'hashed' });
  });

  it('starts fresh when Back and then Forward bring it back', async () => {
    const { ref } = renderCaller(hashSurface(), { routing: { modals: 'hash' } });
    await flush();
    act(() => ref.handle?.open({ label: 'hashed' }));
    await flush();

    act(() => {
      window.history.replaceState(null, '', '/a');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    expect(isShown()).toBe(false);

    act(() => {
      window.history.replaceState(null, '', '/a#.modal.stub=');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    expect(readOptions()).toBeNull();
  });

  it('opens with a push to its hash param and closes by replacing it away', async () => {
    const { ref } = renderCaller(hashSurface(), { routing: { modals: 'hash' } });

    act(() => ref.handle?.open({ page: 'security' }));
    await flush();
    expect(isShown()).toBe(true);
    expect(window.location.hash).toBe('#.modal.stub=security');

    act(() => ref.handle?.close());
    await flush();
    expect(isShown()).toBe(false);
    expect(window.location.hash).toBe('');
  });

  it('stays open on Back when the adapter pathname lags the restored hash by a commit', async () => {
    const host = hostStore({ pathname: '/a' });
    const { ref } = renderCaller(hashSurface(), {
      routing: { adapter: { usePathname: host.usePathname }, modals: 'hash' },
    });
    act(() => ref.handle?.open());
    await flush();
    expect(isShown()).toBe(true);

    act(() => {
      window.history.pushState(null, '', '/b');
      window.dispatchEvent(new PopStateEvent('popstate'));
      host.set({ pathname: '/b' });
    });
    await flush();
    expect(isShown()).toBe(false);

    act(() => {
      window.history.pushState(null, '', '/a#.modal.stub=');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    expect(isShown()).toBe(true);

    act(() => host.set({ pathname: '/a' }));
    await flush();
    expect(isShown()).toBe(true);
    expect(window.location.hash).toBe('#.modal.stub=');
  });

  it('closes when a memory router that supplies the hash moves to another pathname with it', async () => {
    const host = hostStore({ pathname: '/a' });
    const adapter = {
      usePathname: host.usePathname,
      useHash: host.useHash,
      push: host.navigate,
      replace: host.navigate,
      readUrl: host.readUrl,
    };
    const { ref } = renderCaller(hashSurface(), { routing: { adapter, modals: 'hash' } });
    act(() => ref.handle?.open());
    await flush();
    expect(isShown()).toBe(true);
    expect(host.hash).toBe('.modal.stub=');
    expect(window.location.hash).toBe('');

    act(() => host.set({ pathname: '/b' }));
    await flush();
    expect(isShown()).toBe(false);
    expect(host.hash).toBe('');
  });

  it('closes when the host moves to another pathname with the hash carried along', async () => {
    const { ref } = renderCaller(hashSurface(), { routing: { modals: 'hash' } });
    act(() => ref.handle?.open());
    await flush();

    act(() => {
      window.history.pushState(null, '', '/a?q=2#.modal.stub=');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    expect(isShown()).toBe(true);

    act(() => {
      window.history.pushState(null, '', '/b#.modal.stub=');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    expect(isShown()).toBe(false);
    expect(window.location.hash).toBe('');
  });
});
