'use client';

import { FloatingArrow, useMergeRefs } from '@floating-ui/react';
import React from 'react';

import { parsePlacement } from '../utils/side-offset';
import { ComboboxContext } from './combobox-context';
import { useRequiredContext } from '../../utils/context';

export type ComboboxArrowProps = Omit<React.ComponentPropsWithoutRef<typeof FloatingArrow>, 'context'>;

export const ComboboxArrow = React.forwardRef<SVGSVGElement, ComboboxArrowProps>(function ComboboxArrow(props, ref) {
  const { floatingContext, arrowRef, placement } = useRequiredContext(ComboboxContext, 'Combobox.Root');
  const mergedRef = useMergeRefs([arrowRef, ref]);
  const side = parsePlacement(placement).side;

  return (
    <FloatingArrow
      data-side={side}
      {...props}
      ref={mergedRef}
      context={floatingContext}
    />
  );
});
