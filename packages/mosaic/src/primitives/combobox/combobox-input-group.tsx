'use client';

import React from 'react';

import { type ComponentProps, useRender } from '../utils';
import { useRequiredContext } from '../utils/context';
import { ComboboxContext } from './combobox-context';

export type ComboboxInputGroupProps = ComponentProps<'div'>;

export const ComboboxInputGroup = React.forwardRef<HTMLDivElement, ComboboxInputGroupProps>(
  function ComboboxInputGroup(props, ref) {
    const { render, ...otherProps } = props;
    const { setInputGroup } = useRequiredContext(ComboboxContext, 'Combobox.Root');

    return useRender({
      defaultTagName: 'div',
      render,
      ref: [ref, setInputGroup],
      props: otherProps,
    });
  },
);
