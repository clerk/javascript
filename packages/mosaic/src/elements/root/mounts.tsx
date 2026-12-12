'use client';

import type { ReactElement, ReactNode } from 'react';
import { Suspense, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

export interface Mount {
  key: string;
  node: Element;
  element: ReactElement;
  fallback: ReactNode;
}

export type MountStore = ReturnType<typeof createMountStore>;

/** Renders each mount in `store` as a portal into its node, from where `Mounts` sits in the tree. */
export function Mounts({ store }: { store: MountStore }): ReactElement {
  const mounts = useSyncExternalStore(store.subscribe, store.get);
  return (
    <>
      {mounts.map(({ key, node, element, fallback }) =>
        createPortal(<Suspense fallback={fallback}>{element}</Suspense>, node, key),
      )}
    </>
  );
}

export function createMountStore() {
  let mounts: readonly Mount[] = [];
  const listeners = new Set<() => void>();
  const write = (next: readonly Mount[]) => {
    mounts = next;
    listeners.forEach(listener => listener());
  };

  return {
    get: () => mounts,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set: (mount: Mount) => {
      const index = mounts.findIndex(other => other.key === mount.key);
      write(index === -1 ? [...mounts, mount] : mounts.map(other => (other.key === mount.key ? mount : other)));
    },
    remove: (key: string) => write(mounts.filter(mount => mount.key !== key)),
  };
}
