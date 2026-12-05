'use client';

import {
  createContext,
  type MutableRefObject,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

interface OrderedListContextValue {
  register: (node: HTMLElement) => void;
  unregister: (node: HTMLElement) => void;
  indexes: ReadonlyMap<HTMLElement, number>;
  elementsRef: MutableRefObject<Array<HTMLElement | null>>;
  labelsRef: MutableRefObject<Array<string | null>>;
}

const OrderedListContext = createContext<OrderedListContextValue>({
  register: () => {},
  unregister: () => {},
  indexes: new Map(),
  elementsRef: { current: [] },
  labelsRef: { current: [] },
});

export interface OrderedListProps {
  elementsRef: MutableRefObject<Array<HTMLElement | null>>;
  labelsRef: MutableRefObject<Array<string | null>>;
  children: ReactNode;
}

/**
 * Indexes its items by DOM position, like Floating UI's `FloatingList`, and indexes them again
 * when they move without mounting or unmounting, such as a keyed list that sorts itself.
 */
export function OrderedList({ elementsRef, labelsRef, children }: OrderedListProps) {
  const [nodes, setNodes] = useState<ReadonlySet<HTMLElement>>(() => new Set());
  const [order, setOrder] = useState<readonly HTMLElement[]>([]);

  const register = useCallback((node: HTMLElement) => {
    setNodes(prev => new Set(prev).add(node));
  }, []);
  const unregister = useCallback((node: HTMLElement) => {
    setNodes(prev => {
      const next = new Set(prev);
      next.delete(node);
      return next;
    });
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- Items can move in the DOM without registering again, so the order is read after every commit; isSameOrder keeps it from looping.
  useLayoutEffect(() => {
    const sorted = [...nodes].sort(byDocumentPosition);
    setOrder(prev => (isSameOrder(prev, sorted) ? prev : sorted));
  });

  const indexes = useMemo(() => new Map(order.map((node, index) => [node, index])), [order]);
  const value = useMemo(
    () => ({ register, unregister, indexes, elementsRef, labelsRef }),
    [register, unregister, indexes, elementsRef, labelsRef],
  );

  return <OrderedListContext.Provider value={value}>{children}</OrderedListContext.Provider>;
}

/**
 * Registers an item with the nearest `OrderedList` and returns its index, or -1 outside one or before it
 * has one. Typeahead reads `label`, or the item's text when it is `undefined`.
 */
export function useOrderedListItem({ label }: { label?: string | null } = {}) {
  const { register, unregister, indexes, elementsRef, labelsRef } = useContext(OrderedListContext);
  const [index, setIndex] = useState<number | null>(null);
  const nodeRef = useRef<HTMLElement | null>(null);

  const ref = useCallback(
    (node: HTMLElement | null) => {
      nodeRef.current = node;
      if (index !== null) {
        elementsRef.current[index] = node;
        labelsRef.current[index] = label === undefined ? (node?.textContent ?? null) : label;
      }
    },
    [index, elementsRef, labelsRef, label],
  );

  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (node === null) {
      return undefined;
    }
    register(node);
    return () => unregister(node);
  }, [register, unregister]);

  useLayoutEffect(() => {
    const next = nodeRef.current === null ? undefined : indexes.get(nodeRef.current);
    if (next !== undefined) {
      setIndex(next);
    }
  }, [indexes]);

  return useMemo(() => ({ ref, index: index ?? -1 }), [ref, index]);
}

function byDocumentPosition(a: HTMLElement, b: HTMLElement): number {
  const position = a.compareDocumentPosition(b);
  if (position & Node.DOCUMENT_POSITION_FOLLOWING || position & Node.DOCUMENT_POSITION_CONTAINED_BY) {
    return -1;
  }
  if (position & Node.DOCUMENT_POSITION_PRECEDING || position & Node.DOCUMENT_POSITION_CONTAINS) {
    return 1;
  }
  return 0;
}

function isSameOrder(a: readonly HTMLElement[], b: readonly HTMLElement[]): boolean {
  return a.length === b.length && a.every((node, index) => node === b[index]);
}
