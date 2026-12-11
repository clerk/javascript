'use client';

import React, { useState } from 'react';

import { DirectionContext } from '../direction-provider';
import { CompositeItemsContext, useComposite, useCompositeItems } from '../hooks/use-composite';
import { type ComponentProps, mergeProps, useRender } from '../utils';
import { useRequiredContext } from '../utils/context';
import { TabsContext } from './tabs-context';

export type TabsListProps = ComponentProps<'div'>;

export const TabsList = React.forwardRef<HTMLDivElement, TabsListProps>(function TabsList(props, ref) {
  const { render, ...otherProps } = props;
  const { orientation, value } = useRequiredContext(TabsContext, 'Tabs.Root');
  const direction = React.useContext(DirectionContext);
  const [element, setElement] = useState<HTMLDivElement | null>(null);

  const items = useCompositeItems();

  const composite = useComposite(element, {
    getItems: items.getItems,
    preferred: { key: value, getItem: () => items.getItem(value) },
    orientation,
    rtl: orientation === 'horizontal' && direction === 'rtl',
  });

  return (
    <CompositeItemsContext.Provider value={items}>
      {useRender({
        defaultTagName: 'div',
        render,
        ref: [setElement, ref],
        props: mergeProps<'div'>(
          { role: 'tablist', 'aria-orientation': orientation, onKeyDown: composite.handleKeyDown },
          otherProps,
        ),
      })}
    </CompositeItemsContext.Provider>
  );
});
