'use client';

import type { ReactNode } from 'react';

import { Portal } from '../portal';
import { PopoverContext } from './popover-context';
import { useRequiredContext } from '../../utils/context';

export interface PopoverPortalProps {
  children: ReactNode;
  root?: HTMLElement | null | React.RefObject<HTMLElement | null>;
}

export function PopoverPortal(props: PopoverPortalProps) {
  const { mounted } = useRequiredContext(PopoverContext, 'Popover.Root');
  if (!mounted) {
    return null;
  }
  return <Portal root={props.root}>{props.children}</Portal>;
}
