'use client';

import type { ReactNode } from 'react';

import { Portal } from '../portal';
import { DialogContext } from './dialog-context';
import { useRequiredContext } from '../../utils/context';

export interface DialogPortalProps {
  children: ReactNode;
  root?: HTMLElement | null | React.RefObject<HTMLElement | null>;
}

export function DialogPortal(props: DialogPortalProps) {
  const { mounted } = useRequiredContext(DialogContext, 'Dialog.Root');

  if (!mounted) {
    return null;
  }

  return <Portal root={props.root}>{props.children}</Portal>;
}
