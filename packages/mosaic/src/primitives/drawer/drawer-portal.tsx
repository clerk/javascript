'use client';

import type { ReactNode } from 'react';

import { Portal } from '../portal';
import { DrawerContext } from './drawer-context';
import { useRequiredContext } from '../../utils/context';

export interface DrawerPortalProps {
  children: ReactNode;
  root?: HTMLElement | null | React.RefObject<HTMLElement | null>;
}

export function DrawerPortal(props: DrawerPortalProps) {
  const { mounted } = useRequiredContext(DrawerContext, 'Drawer.Root');

  if (!mounted) {
    return null;
  }

  return <Portal root={props.root}>{props.children}</Portal>;
}
