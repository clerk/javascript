import { act, render } from '@testing-library/react';
import React, { StrictMode, Suspense, useLayoutEffect, useRef } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createLoadable, gate, useLoaded } from '../loadable';

type Greeting = (props: { name: string }) => React.ReactElement;
type GreetingModule = { Greeting: Greeting; Farewell: Greeting };

const greetingModule: GreetingModule = {
  Greeting: ({ name }) => <span>hello {name}</span>,
  Farewell: ({ name }) => <span>bye {name}</span>,
};

function deferredLoader<T>() {
  const attempts: { resolve: (value: T) => void; reject: (error: unknown) => void }[] = [];
  const loader = vi.fn(
    () =>
      new Promise<T>((resolve, reject) => {
        attempts.push({ resolve, reject });
      }),
  );
  return { loader, attempts };
}

const settle = (attempt: () => void) =>
  act(() => {
    attempt();
    return Promise.resolve();
  });

const RETRY_WINDOW_MS = 2000;

async function failEveryAttempt(attempts: { reject: (error: unknown) => void }[], error: unknown, first = 0) {
  for (let attempt = first; attempt < first + 3; attempt++) {
    await act(async () => {
      attempts[attempt].reject(error);
      await vi.advanceTimersByTimeAsync(RETRY_WINDOW_MS);
    });
  }
}

const renderInSuspense = (ui: React.ReactNode) => render(<Suspense fallback={<i>suspense fallback</i>}>{ui}</Suspense>);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('gate', () => {
  it('renders nothing without suspending while the module loads, then renders the component', async () => {
    const { loader, attempts } = deferredLoader<GreetingModule>();
    const loadable = createLoadable('greeting', loader);
    const Greeting = gate(loadable, m => m.Greeting);
    const Farewell = gate(loadable, m => m.Farewell);

    const { container } = renderInSuspense(
      <>
        <Greeting name='ada' />
        <Farewell name='ada' />
      </>,
    );

    expect(container.textContent).toBe('');
    expect(loader).toHaveBeenCalledTimes(1);

    await settle(() => attempts[0].resolve(greetingModule));

    expect(container.textContent).toBe('hello adabye ada');
  });

  it('loads once when unmounted before the module resolves', async () => {
    const { loader, attempts } = deferredLoader<GreetingModule>();
    const loadable = createLoadable('greeting', loader);
    const Greeting = gate(loadable, m => m.Greeting);
    const consoleError = vi.spyOn(console, 'error');

    const { container, unmount } = render(
      <StrictMode>
        <Greeting name='ada' />
      </StrictMode>,
    );
    unmount();
    await settle(() => attempts[0].resolve(greetingModule));

    expect(container.textContent).toBe('');
    expect(loader).toHaveBeenCalledTimes(1);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('renders the latest props when they change before the module resolves', async () => {
    const { loader, attempts } = deferredLoader<GreetingModule>();
    const Greeting = gate(createLoadable('greeting', loader), m => m.Greeting);

    const { container, rerender } = renderInSuspense(<Greeting name='ada' />);
    rerender(
      <Suspense fallback={<i>suspense fallback</i>}>
        <Greeting name='grace' />
      </Suspense>,
    );
    await settle(() => attempts[0].resolve(greetingModule));

    expect(container.textContent).toBe('hello grace');
  });

  it('retries a failed load after a delay without reporting an error', async () => {
    vi.useFakeTimers();
    const { loader, attempts } = deferredLoader<GreetingModule>();
    const Greeting = gate(createLoadable('greeting', loader), m => m.Greeting);
    const consoleError = vi.spyOn(console, 'error');

    const { container, rerender } = renderInSuspense(<Greeting name='ada' />);
    await settle(() => attempts[0].reject(new Error('chunk failed')));
    rerender(
      <Suspense fallback={<i>suspense fallback</i>}>
        <Greeting name='grace' />
      </Suspense>,
    );
    expect(loader).toHaveBeenCalledTimes(1);

    await act(() => vi.advanceTimersByTimeAsync(RETRY_WINDOW_MS));
    expect(loader).toHaveBeenCalledTimes(2);
    await settle(() => attempts[1].resolve(greetingModule));

    expect(container.textContent).toBe('hello grace');
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('keeps siblings mounted when every attempt fails and retries on the next mount', async () => {
    vi.useFakeTimers();
    const { loader, attempts } = deferredLoader<GreetingModule>();
    const Greeting = gate(createLoadable('greeting', loader), m => m.Greeting);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('chunk failed');

    const { container, rerender } = renderInSuspense(
      <>
        <span>sibling</span>
        <Greeting name='ada' />
      </>,
    );
    await failEveryAttempt(attempts, error);

    expect(container.textContent).toBe('sibling');
    expect(loader).toHaveBeenCalledTimes(3);
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith('[Clerk UI] Failed to load "greeting"', error);

    rerender(
      <Suspense fallback={<i>suspense fallback</i>}>
        <span>sibling</span>
        <Greeting name='ada' />
        <Greeting name='grace' />
      </Suspense>,
    );
    expect(loader).toHaveBeenCalledTimes(4);

    await settle(() => attempts[3].resolve(greetingModule));

    expect(container.textContent).toBe('siblinghello adahello grace');
  });

  it('loads again when a mounted consumer renders after every attempt failed', async () => {
    vi.useFakeTimers();
    const { loader, attempts } = deferredLoader<GreetingModule>();
    const Greeting = gate(createLoadable('greeting', loader), m => m.Greeting);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const { container, rerender } = renderInSuspense(<Greeting name='ada' />);
    await failEveryAttempt(attempts, new Error('chunk failed'));
    expect(container.textContent).toBe('');

    rerender(
      <Suspense fallback={<i>suspense fallback</i>}>
        <Greeting name='grace' />
      </Suspense>,
    );
    expect(loader).toHaveBeenCalledTimes(4);

    await settle(() => attempts[3].resolve(greetingModule));

    expect(container.textContent).toBe('hello grace');
  });

  it('reports a failed load once to a mounted consumer, however often it renders', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { loader, attempts } = deferredLoader<GreetingModule>();
    const loadable = createLoadable('greeting', loader);
    const onFailed = vi.fn();

    function Consumer({ name }: { name: string }) {
      const module = useLoaded(loadable, { onFailed });
      return module ? <module.Greeting name={name} /> : null;
    }

    const { rerender, unmount } = render(<Consumer name='ada' />);
    rerender(<Consumer name='grace' />);
    rerender(<Consumer name='ada' />);
    await failEveryAttempt(attempts, new Error('chunk failed'));

    expect(onFailed).toHaveBeenCalledTimes(1);

    rerender(<Consumer name='grace' />);
    unmount();
    await failEveryAttempt(attempts, new Error('chunk failed'), 3);

    expect(onFailed).toHaveBeenCalledTimes(1);
  });

  it('does not load while disabled', () => {
    const { loader } = deferredLoader<GreetingModule>();
    const loadable = createLoadable('greeting', loader);

    function Consumer({ enabled }: { enabled: boolean }) {
      useLoaded(loadable, { enabled });
      return null;
    }

    const { rerender } = render(<Consumer enabled={false} />);
    rerender(<Consumer enabled={false} />);
    expect(loader).not.toHaveBeenCalled();

    rerender(<Consumer enabled />);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('hydrates server HTML without a mismatch when the module has already loaded', async () => {
    const loadable = createLoadable('greeting', () => Promise.resolve(greetingModule));
    const Greeting = gate(loadable, m => m.Greeting);
    const page = (
      <div>
        <Greeting name='ada' />
      </div>
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(page);
    await loadable.load();
    const consoleError = vi.spyOn(console, 'error');
    const onRecoverableError = vi.fn();

    await act(() => {
      hydrateRoot(container, page, { onRecoverableError });
      return Promise.resolve();
    });

    expect(container.textContent).toBe('hello ada');
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('renders a preloaded module in the first commit', async () => {
    const loadable = createLoadable('greeting', () => Promise.resolve(greetingModule));
    const Greeting = gate(loadable, m => m.Greeting);
    await loadable.load();
    let firstCommit: string | null | undefined;

    function FirstCommit({ children }: { children: React.ReactNode }) {
      const ref = useRef<HTMLDivElement>(null);
      useLayoutEffect(() => {
        firstCommit = ref.current?.textContent;
      }, []);
      return <div ref={ref}>{children}</div>;
    }

    renderInSuspense(
      <FirstCommit>
        <Greeting name='ada' />
      </FirstCommit>,
    );

    expect(firstCommit).toBe('hello ada');
  });
});
