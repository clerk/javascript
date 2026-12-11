'use client';

import type { ReactNode } from 'react';

import { Portal } from '../portal';
import { useRequiredContext } from '../utils/context';
import { ComboboxContext } from './combobox-context';

export interface ComboboxPortalProps {
  children: ReactNode;
  root?: HTMLElement | null | React.RefObject<HTMLElement | null>;
}

export function ComboboxPortal(props: ComboboxPortalProps) {
  const { mounted } = useRequiredContext(ComboboxContext, 'Combobox.Root');
  if (!mounted) {
    return null;
  }
  return <Portal root={props.root}>{props.children}</Portal>;
}
