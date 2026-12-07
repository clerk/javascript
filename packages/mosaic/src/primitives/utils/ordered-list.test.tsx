import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { OrderedList, useOrderedListItem } from './ordered-list';

afterEach(() => {
  cleanup();
});

function Item({ name, label }: { name: string; label?: string | null }) {
  const { ref, index } = useOrderedListItem({ label });
  return (
    <div
      ref={ref}
      data-testid={name}
      data-index={index}
    >
      {name}
    </div>
  );
}

interface ListItem {
  name: string;
  label?: string | null;
}

function setup(items: readonly ListItem[]) {
  const elementsRef: React.MutableRefObject<Array<HTMLElement | null>> = { current: [] };
  const labelsRef: React.MutableRefObject<Array<string | null>> = { current: [] };
  const ui = (next: readonly ListItem[]) => (
    <OrderedList
      elementsRef={elementsRef}
      labelsRef={labelsRef}
    >
      {next.map(item => (
        <Item
          key={item.name}
          name={item.name}
          label={item.label}
        />
      ))}
    </OrderedList>
  );
  const result = render(ui(items));
  return {
    elementsRef,
    labelsRef,
    rerender: (next: readonly ListItem[]) => result.rerender(ui(next)),
  };
}

function indexOf(name: string) {
  return screen.getByTestId(name).getAttribute('data-index');
}

function names(elements: ReadonlyArray<HTMLElement | null>) {
  return elements.map(element => element?.textContent ?? null);
}

describe('OrderedList', () => {
  it('indexes items by DOM position and fills the element and label refs', () => {
    const { elementsRef, labelsRef } = setup([{ name: 'Apple' }, { name: 'Banana' }, { name: 'Cherry' }]);

    expect([indexOf('Apple'), indexOf('Banana'), indexOf('Cherry')]).toEqual(['0', '1', '2']);
    expect(names(elementsRef.current)).toEqual(['Apple', 'Banana', 'Cherry']);
    expect(labelsRef.current).toEqual(['Apple', 'Banana', 'Cherry']);
  });

  it('indexes keyed items again when they move without remounting', () => {
    const { elementsRef, labelsRef, rerender } = setup([{ name: 'Apple' }, { name: 'Banana' }, { name: 'Cherry' }]);
    const cherry = screen.getByTestId('Cherry');

    rerender([{ name: 'Cherry' }, { name: 'Apple' }, { name: 'Banana' }]);

    expect(screen.getByTestId('Cherry')).toBe(cherry);
    expect([indexOf('Cherry'), indexOf('Apple'), indexOf('Banana')]).toEqual(['0', '1', '2']);
    expect(names(elementsRef.current)).toEqual(['Cherry', 'Apple', 'Banana']);
    expect(labelsRef.current).toEqual(['Cherry', 'Apple', 'Banana']);
  });

  it('indexes keyed items again when the list reverses', () => {
    const names5 = ['Apple', 'Banana', 'Cherry', 'Date', 'Elder'];
    const { elementsRef, rerender } = setup(names5.map(name => ({ name })));

    rerender([...names5].reverse().map(name => ({ name })));

    expect(names5.map(indexOf)).toEqual(['4', '3', '2', '1', '0']);
    expect(names(elementsRef.current)).toEqual([...names5].reverse());
  });

  it('skips an item whose ref is never attached', () => {
    const elementsRef: React.MutableRefObject<Array<HTMLElement | null>> = { current: [] };
    const labelsRef: React.MutableRefObject<Array<string | null>> = { current: [] };
    function Detached() {
      const { index } = useOrderedListItem();
      return (
        <div
          data-testid='Detached'
          data-index={index}
        />
      );
    }
    render(
      <OrderedList
        elementsRef={elementsRef}
        labelsRef={labelsRef}
      >
        <Item name='Apple' />
        <Detached />
        <Item name='Banana' />
      </OrderedList>,
    );

    expect([indexOf('Apple'), indexOf('Detached'), indexOf('Banana')]).toEqual(['0', '-1', '1']);
  });

  it('closes the gap when an item unmounts', () => {
    const { elementsRef, rerender } = setup([{ name: 'Apple' }, { name: 'Banana' }, { name: 'Cherry' }]);

    rerender([{ name: 'Apple' }, { name: 'Cherry' }]);

    expect([indexOf('Apple'), indexOf('Cherry')]).toEqual(['0', '1']);
    expect(names(elementsRef.current.slice(0, 2))).toEqual(['Apple', 'Cherry']);
    expect(elementsRef.current[2] ?? null).toBeNull();
  });

  it('indexes an item that mounts between others', () => {
    const { elementsRef, rerender } = setup([{ name: 'Apple' }, { name: 'Cherry' }]);

    rerender([{ name: 'Apple' }, { name: 'Banana' }, { name: 'Cherry' }]);

    expect([indexOf('Apple'), indexOf('Banana'), indexOf('Cherry')]).toEqual(['0', '1', '2']);
    expect(names(elementsRef.current)).toEqual(['Apple', 'Banana', 'Cherry']);
  });

  it('follows an item whose element is replaced, then moves', () => {
    const elementsRef: React.MutableRefObject<Array<HTMLElement | null>> = { current: [] };
    const labelsRef: React.MutableRefObject<Array<string | null>> = { current: [] };
    function Swappable({ name, asSpan }: { name: string; asSpan: boolean }) {
      const { ref, index } = useOrderedListItem();
      return asSpan ? (
        <span
          ref={ref}
          data-testid={name}
          data-index={index}
        >
          {name}
        </span>
      ) : (
        <div
          ref={ref}
          data-testid={name}
          data-index={index}
        >
          {name}
        </div>
      );
    }
    const ui = (order: readonly string[], spanned: string | null) => (
      <OrderedList
        elementsRef={elementsRef}
        labelsRef={labelsRef}
      >
        {order.map(name => (
          <Swappable
            key={name}
            name={name}
            asSpan={name === spanned}
          />
        ))}
      </OrderedList>
    );
    const { rerender } = render(ui(['Apple', 'Banana', 'Cherry'], null));

    rerender(ui(['Apple', 'Banana', 'Cherry'], 'Apple'));
    rerender(ui(['Banana', 'Cherry', 'Apple'], 'Apple'));

    expect([indexOf('Banana'), indexOf('Cherry'), indexOf('Apple')]).toEqual(['0', '1', '2']);
    expect(names(elementsRef.current)).toEqual(['Banana', 'Cherry', 'Apple']);
  });

  it('stores the label it is given in place of the text, including null', () => {
    const { labelsRef } = setup([
      { name: 'Apple', label: 'Fruit' },
      { name: 'Banana', label: null },
      { name: 'Cherry' },
    ]);

    expect(labelsRef.current).toEqual(['Fruit', null, 'Cherry']);
  });
});

describe('useOrderedListItem', () => {
  it('returns -1 outside an OrderedList', () => {
    render(<Item name='Apple' />);

    expect(indexOf('Apple')).toBe('-1');
  });
});
