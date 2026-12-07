'use client';

import type { ReactNode } from 'react';

import { useMenuContext } from './menu-context';

export interface MenuCollectionProps<Item> {
  /** Renders one matching item. Annotate `item` with the type of `Root`'s `items`. */
  children: (item: Item) => ReactNode;
}

/** Renders the root's `items` that match the text in `Menu.Input`, best match first. */
export function MenuCollection<Item>({ children }: MenuCollectionProps<Item>) {
  const { filteredItems } = useMenuContext();
  // eslint-disable-next-line typescript/consistent-type-assertions -- Context cannot carry Root's item type to a sibling; the caller annotates `children` with it.
  const items = filteredItems as readonly Item[];
  return <>{items.map(children)}</>;
}
