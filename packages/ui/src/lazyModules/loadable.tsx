import type React from 'react';
import { useCallback, useLayoutEffect, useSyncExternalStore } from 'react';

type LoadableState<T> =
  | { status: 'idle' }
  | { status: 'loading'; promise: Promise<T> }
  | { status: 'loaded'; value: T }
  | { status: 'failed'; error: unknown };

export type Loadable<T> = {
  name: string;
  peek: () => T | undefined;
  load: () => Promise<T>;
  subscribe: (onChange: () => void) => () => void;
};

export function createLoadable<T>(name: string, loader: () => Promise<T>): Loadable<T> {
  let state: LoadableState<T> = { status: 'idle' };
  const listeners = new Set<() => void>();

  const load = (): Promise<T> => {
    if (state.status === 'loaded') {
      return Promise.resolve(state.value);
    }
    if (state.status === 'loading') {
      return state.promise;
    }
    const promise = new Promise<T>(resolve => resolve(loader())).then(
      value => {
        state = { status: 'loaded', value };
        listeners.forEach(listener => listener());
        return value;
      },
      error => {
        state = { status: 'failed', error };
        console.error(`[Clerk UI] Failed to load "${name}"`, error);
        throw error;
      },
    );
    state = { status: 'loading', promise };
    return promise;
  };

  return {
    name,
    peek: () => (state.status === 'loaded' ? state.value : undefined),
    load,
    subscribe: onChange => {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
  };
}

const ignore = () => {};

export function useAllLoaded(loadables: readonly Loadable<unknown>[]): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const unsubscribes = loadables.map(loadable => loadable.subscribe(onChange));
      return () => unsubscribes.forEach(unsubscribe => unsubscribe());
    },
    [loadables],
  );
  const allLoaded = useCallback(() => loadables.every(loadable => loadable.peek() !== undefined), [loadables]);
  const ready = useSyncExternalStore(subscribe, allLoaded, allLoaded);

  useLayoutEffect(() => {
    loadables.forEach(loadable => {
      if (loadable.peek() === undefined) {
        loadable.load().catch(ignore);
      }
    });
  }, [loadables]);

  return ready;
}

export function useLoaded<T>(loadable: Loadable<T>): T | undefined {
  const value = useSyncExternalStore(loadable.subscribe, loadable.peek, loadable.peek);

  useLayoutEffect(() => {
    if (loadable.peek() === undefined) {
      loadable.load().catch(ignore);
    }
  }, [loadable]);

  return value;
}

export function gate<M, P extends object>(
  loadable: Loadable<M>,
  pick: (module: M) => React.ComponentType<P>,
): React.FunctionComponent<P> {
  return function Gate(props: P) {
    const module = useLoaded(loadable);
    if (module === undefined) {
      return null;
    }
    const Component = pick(module);
    return <Component {...props} />;
  };
}
