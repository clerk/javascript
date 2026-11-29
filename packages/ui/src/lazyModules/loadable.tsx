import { retry } from '@clerk/shared/retry';
import type React from 'react';
import { useSyncExternalStore } from 'react';

import { useSafeLayoutEffect } from '../hooks/useSafeLayoutEffect';

const LOAD_ATTEMPTS = 3;

type LoadableState<T> =
  | { status: 'idle' }
  | { status: 'loading'; promise: Promise<T> }
  | { status: 'loaded'; value: T };

export type Loadable<T> = {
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
    const promise = retry(loader, { shouldRetry: (_, iterations) => iterations < LOAD_ATTEMPTS }).then(
      value => {
        state = { status: 'loaded', value };
        listeners.forEach(listener => listener());
        return value;
      },
      error => {
        state = { status: 'idle' };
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

const nothingOnServer = () => undefined;

type UseLoadedOptions = {
  enabled?: boolean;
  onFailed?: () => void;
};

export function useLoaded<T>(
  loadable: Loadable<T>,
  { enabled = true, onFailed }: UseLoadedOptions = {},
): T | undefined {
  const value = useSyncExternalStore(loadable.subscribe, loadable.peek, nothingOnServer);

  useSafeLayoutEffect(() => {
    if (!enabled || loadable.peek() !== undefined) {
      return;
    }
    let active = true;
    loadable.load().catch(() => {
      if (active) {
        onFailed?.();
      }
    });
    return () => {
      active = false;
    };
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
