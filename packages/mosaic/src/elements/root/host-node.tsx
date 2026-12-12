'use client';

import * as stylex from '@stylexjs/stylex';
import type { ReactElement } from 'react';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { isUIRootRequest } from '../context';
import { styles } from './host-node.styles';
import type { MountStore } from './mounts';
import { createMountStore, Mounts } from './mounts';
import type { MountTarget } from './root';

/** Makes a mount target that renders into `store`. A `HostNode` renders the elements the host puts in it from its own store, so they get its React context. */
export const MountInto = createContext<((store: MountStore) => MountTarget['mount']) | null>(null);

/** An element whose content the host renders: `mount` gets the node once React has placed it, `unmount` gets it back on removal. */
export function HostNode({
  mount,
  unmount,
}: {
  mount: (el: HTMLDivElement) => void;
  unmount?: (el: HTMLDivElement) => void;
}): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const mountInto = useContext(MountInto);
  const [store] = useState(createMountStore);
  const target = useMemo<MountTarget | null>(
    () => (mountInto ? { mount: mountInto(store) } : null),
    [mountInto, store],
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const onRequest = (event: Event) => {
      if (!target || !isUIRootRequest(event)) {
        return;
      }
      event.stopImmediatePropagation();
      event.callback(target, () => {});
    };
    el.addEventListener('context-request', onRequest);
    mount(el);
    return () => {
      unmount?.(el);
      el.removeEventListener('context-request', onRequest);
    };
  }, [mount, unmount, target]);

  return (
    <>
      <div
        ref={ref}
        {...stylex.props(styles.hostNode)}
      />
      <Mounts store={store} />
    </>
  );
}
