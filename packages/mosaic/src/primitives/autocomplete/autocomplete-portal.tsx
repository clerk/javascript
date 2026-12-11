'use client';

import type { ReactNode } from 'react';

import { Portal } from '../portal';
import { useRequiredContext } from '../utils/context';
import { AutocompleteContext } from './autocomplete-context';

export interface AutocompletePortalProps {
  children: ReactNode;
  root?: HTMLElement | null | React.RefObject<HTMLElement | null>;
}

export function AutocompletePortal(props: AutocompletePortalProps) {
  const { mounted } = useRequiredContext(AutocompleteContext, 'Autocomplete.Root');
  if (!mounted) {
    return null;
  }
  return <Portal root={props.root}>{props.children}</Portal>;
}
