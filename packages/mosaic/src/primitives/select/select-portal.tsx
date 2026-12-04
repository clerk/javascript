'use client';

import type { ReactNode } from 'react';

import { Portal } from '../portal';
import { SelectContext } from './select-context';
import { useRequiredContext } from '../../utils/context';

export interface SelectPortalProps {
  children: ReactNode;
  root?: HTMLElement | null | React.RefObject<HTMLElement | null>;
}

export function SelectPortal(props: SelectPortalProps) {
  const { mounted } = useRequiredContext(SelectContext, 'Select.Root');
  if (!mounted) {
    return null;
  }
  return <Portal root={props.root}>{props.children}</Portal>;
}
