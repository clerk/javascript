'use client';

import * as stylex from '@stylexjs/stylex';
import type { ReactElement } from 'react';
import { createContext, useContext, useEffect, useRef } from 'react';

import { isUIRootRequest } from '../context';
import { styles } from './host-node.styles';
import type { UIRoot } from './root';

/** The UI root a `HostNode` renders in. Elements the host puts in the node render in it too. */
export const HostNodeRoot = createContext<UIRoot | null>(null);

/** An element whose content the host renders: `mount` gets the node once React has placed it, `unmount` gets it back on removal. */
export function HostNode({
  mount,
  unmount,
}: {
  mount: (el: HTMLDivElement) => void;
  unmount?: (el: HTMLDivElement) => void;
}): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const root = useContext(HostNodeRoot);

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const onRequest = (event: Event) => {
      if (!root || !isUIRootRequest(event)) {
        return;
      }
      event.stopImmediatePropagation();
      event.callback(root, () => {});
    };
    el.addEventListener('context-request', onRequest);
    mount(el);
    return () => {
      unmount?.(el);
      el.removeEventListener('context-request', onRequest);
    };
  }, [mount, unmount, root]);

  return (
    <div
      ref={ref}
      {...stylex.props(styles.hostNode)}
    />
  );
}
