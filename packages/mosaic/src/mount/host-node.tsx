'use client';

import * as stylex from '@stylexjs/stylex';
import type { ReactElement } from 'react';
import { useEffect, useRef } from 'react';

import { styles } from './host-node.styles';

/** An element whose content the host renders: `mount` gets the node once React has placed it, `unmount` gets it back on removal. */
export function HostNode({
  mount,
  unmount,
}: {
  mount: (el: HTMLDivElement) => void;
  unmount?: (el: HTMLDivElement) => void;
}): ReactElement {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    mount(el);
    return () => unmount?.(el);
  }, [mount, unmount]);

  return (
    <div
      ref={ref}
      {...stylex.props(styles.hostNode)}
    />
  );
}
