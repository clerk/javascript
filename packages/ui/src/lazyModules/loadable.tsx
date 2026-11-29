import type React from 'react';
import { useSyncExternalStore } from 'react';

import { useSafeLayoutEffect } from '../hooks/useSafeLayoutEffect';

const MAX_LOAD_ATTEMPTS = 3;

type LoadableState<T> =
  | { status: 'idle'; failures: number }
  | { status: 'loading'; promise: Promise<T> }
  | { status: 'loaded'; value: T }
  | { status: 'failed'; promise: Promise<T> };

export type Loadable<T> = {
  peek: () => T | undefined;
  load: () => Promise<T>;
  subscribe: (onChange: () => void) => () => void;
};

export function createLoadable<T>(name: string, loader: () => Promise<T>): Loadable<T> {
  let state: LoadableState<T> = { status: 'idle', failures: 0 };
  const listeners = new Set<() => void>();

  const load = (): Promise<T> => {
    if (state.status === 'loaded') {
      return Promise.resolve(state.value);
    }
    if (state.status === 'loading' || state.status === 'failed') {
      return state.promise;
    }
    const failures = state.failures + 1;
    const promise = new Promise<T>(resolve => resolve(loader())).then(
      value => {
        state = { status: 'loaded', value };
        listeners.forEach(listener => listener());
        return value;
      },
      error => {
        state = failures < MAX_LOAD_ATTEMPTS ? { status: 'idle', failures } : { status: 'failed', promise };
        console.error(`[Clerk UI] Failed to load "${name}"`, error);
        throw error;
      },
    );
    state = { status: 'loading', promise };
    return promise;
  };

  return {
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
const nothingOnServer = () => undefined;

export function useLoaded<T>(loadable: Loadable<T>): T | undefined {
  const value = useSyncExternalStore(loadable.subscribe, loadable.peek, nothingOnServer);

  useSafeLayoutEffect(() => {
    if (loadable.peek() === undefined) {
      loadable.load().catch(ignore);
    }
  });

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
