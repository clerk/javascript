'use client';

import type { ReactNode } from 'react';

import { Portal } from '../portal';
import { MenuContext } from './menu-context';
import { useRequiredContext } from '../../utils/context';

export interface MenuPortalProps {
  children: ReactNode;
  root?: HTMLElement | null | React.RefObject<HTMLElement | null>;
}

export function MenuPortal(props: MenuPortalProps) {
  const { mounted } = useRequiredContext(MenuContext, 'Menu.Root');
  if (!mounted) {
    return null;
  }
  return <Portal root={props.root}>{props.children}</Portal>;
}
