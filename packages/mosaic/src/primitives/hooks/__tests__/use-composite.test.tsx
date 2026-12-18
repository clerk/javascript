import { act, cleanup, render as renderFirstFrame, screen } from '@testing-library/react';
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, focus, press, query, render, type } from '../../../__tests__/testing';
import {
  CompositeItemsContext,
  type CompositeKeyEvent,
  useComposite,
  useCompositeItem,
  useCompositeItems,
  type UseCompositeOptions,
} from '../use-composite';

afterEach(() => cleanup());

interface ListProps extends Partial<UseCompositeOptions> {
  items?: { name: string; disabled?: boolean; ariaDisabled?: boolean }[];
  selected?: string;
}

const THREE = [{ name: 'One' }, { name: 'Two' }, { name: 'Three' }];

function List({ items = THREE, selected, ...options }: ListProps) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const composite = useComposite(element, {
    getItems: () => Array.from(element?.querySelectorAll<HTMLElement>('[data-item]') ?? []),
    preferred: {
      key: selected,
      getItem: () => element?.querySelector<HTMLElement>(`[data-name="${selected}"]`) ?? undefined,
    },
    ...options,
  });
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Test host; the keys come from the focusable items inside it.
    <div
      ref={setElement}
      onKeyDown={composite.handleKeyDown}
    >
      {items.map(item => (
        <button
          key={item.name}
          data-item
          data-name={item.name}
          disabled={item.disabled}
          aria-disabled={item.ariaDisabled || undefined}
        >
          {item.name}
        </button>
      ))}
      <input aria-label='nested' />
    </div>
  );
}

const button = (name: string) => screen.getByRole('button', { name });

function tabStops() {
  return screen
    .getAllByRole('button')
    .filter(element => element.getAttribute('tabindex') === '0')
    .map(element => element.textContent);
}

describe('useComposite', () => {
  describe('tab stop', () => {
    it('has one tab stop, on the first item by default', async () => {
      await render(<List />);
      expect(tabStops()).toEqual(['One']);
      expect(button('Two')).toHaveAttribute('tabindex', '-1');
    });

    it('starts on the preferred item', async () => {
      await render(<List selected='Two' />);
      expect(tabStops()).toEqual(['Two']);
    });

    it('skips a disabled first item', async () => {
      await render(<List items={[{ name: 'One', disabled: true }, { name: 'Two' }]} />);
      expect(tabStops()).toEqual(['Two']);
    });

    it('does not rest on a preferred item that cannot take focus', async () => {
      await render(
        <List
          selected='One'
          items={[{ name: 'One', disabled: true }, { name: 'Two' }]}
        />,
      );
      expect(tabStops()).toEqual(['Two']);
    });

    it('follows focus from a click', async () => {
      await render(<List />);
      await click(button('Three'));
      expect(tabStops()).toEqual(['Three']);
    });

    it('follows a change of selection', async () => {
      const { rerender } = await render(<List selected='One' />);
      await rerender(<List selected='Three' />);
      expect(tabStops()).toEqual(['Three']);
    });
  });

  describe('keys', () => {
    it('moves along the horizontal axis and ignores the other', async () => {
      await render(<List orientation='horizontal' />);
      button('One').focus();
      await press.ArrowRight();
      expect(button('Two')).toHaveFocus();
      await press.ArrowDown();
      expect(button('Two')).toHaveFocus();
    });

    it('moves along the vertical axis and ignores the other', async () => {
      await render(<List orientation='vertical' />);
      button('One').focus();
      await press.ArrowDown();
      expect(button('Two')).toHaveFocus();
      await press.ArrowRight();
      expect(button('Two')).toHaveFocus();
    });

    it('flips horizontal arrows only in RTL', async () => {
      await render(
        <List
          orientation='both'
          rtl
        />,
      );
      button('One').focus();
      await press.ArrowLeft();
      expect(button('Two')).toHaveFocus();
      await press.ArrowDown();
      expect(button('Three')).toHaveFocus();
    });

    it('loops by default and stops at the edges without loop', async () => {
      const { unmount } = await render(<List orientation='horizontal' />);
      button('One').focus();
      await press.ArrowLeft();
      expect(button('Three')).toHaveFocus();
      unmount();

      await render(
        <List
          orientation='horizontal'
          loop={false}
        />,
      );
      button('One').focus();
      await press.ArrowLeft();
      expect(button('One')).toHaveFocus();
    });

    it('goes to the first and last enabled items with Home and End', async () => {
      await render(
        <List
          orientation='horizontal'
          items={[
            { name: 'One', ariaDisabled: true },
            { name: 'Two' },
            { name: 'Three' },
            { name: 'Four', disabled: true },
          ]}
        />,
      );
      button('Two').focus();
      await press.End();
      expect(button('Three')).toHaveFocus();
      await press.Home();
      expect(button('Two')).toHaveFocus();
    });

    it('skips disabled items', async () => {
      await render(
        <List
          orientation='horizontal'
          items={[
            { name: 'One' },
            { name: 'Two', disabled: true },
            { name: 'Three', ariaDisabled: true },
            { name: 'Four' },
          ]}
        />,
      );
      button('One').focus();
      await press.ArrowRight();
      expect(button('Four')).toHaveFocus();
    });

    it('does nothing when every item is disabled', async () => {
      const onNavigate = vi.fn();
      await render(
        <List
          onNavigate={onNavigate}
          orientation='horizontal'
          items={[
            { name: 'One', ariaDisabled: true },
            { name: 'Two', ariaDisabled: true },
          ]}
        />,
      );
      button('One').focus();
      await press.ArrowRight();
      await press.End();
      expect(button('One')).toHaveFocus();
      expect(onNavigate).not.toHaveBeenCalled();
    });

    it.each([
      ['Control', { ctrlKey: true }],
      ['Meta', { metaKey: true }],
      ['Shift', { shiftKey: true }],
      ['Alt', { altKey: true }],
    ] as const)('still moves with %s held', async (_, modifiers) => {
      await render(<List orientation='horizontal' />);
      button('One').focus();
      await press.ArrowRight(modifiers);
      expect(button('Two')).toHaveFocus();
    });

    it('can leave Home and End alone', async () => {
      await render(
        <List
          orientation='horizontal'
          homeEnd={false}
        />,
      );
      button('Two').focus();
      await press.Home();
      await press.End();
      expect(button('Two')).toHaveFocus();
    });

    it('leaves keys from a nested field alone', async () => {
      await render(<List orientation='horizontal' />);
      const input = query.textbox();
      await type('abc', input);
      await press.ArrowLeft();
      await press.Home();
      expect(input).toHaveFocus();
      expect(input).toHaveProperty('selectionStart', 0);
    });

    it.each([
      ['arrows', 'ArrowRight', false],
      ['arrows', 'End', true],
      ['all', 'End', false],
      ['none', 'ArrowRight', true],
    ] as const)('with stopPropagation %s, %s reaching a parent is %s', async (mode, key, reaches) => {
      const onParent = vi.fn();
      await render(
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Test host; the keys come from the focusable items inside it.
        <div onKeyDown={onParent}>
          <List
            orientation='horizontal'
            stopPropagation={mode}
          />
        </div>,
      );
      button('One').focus();
      await press[key]();
      expect(onParent).toHaveBeenCalledTimes(reaches ? 1 : 0);
    });

    it('ignores a modified key that is not a navigation key', async () => {
      await render(<List orientation='horizontal' />);
      button('One').focus();
      await press('c', { ctrlKey: true });
      expect(button('One')).toHaveFocus();
    });

    it('keeps a nested composite separate from its parent', async () => {
      function Group({ names, children }: { names: string[]; children?: React.ReactNode }) {
        const [element, setElement] = useState<HTMLElement | null>(null);
        const composite = useComposite(element, {
          orientation: 'horizontal',
          getItems: () => Array.from(element?.querySelectorAll<HTMLElement>(':scope > button') ?? []),
        });
        return (
          // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Test host; the keys come from the focusable items inside it.
          <div
            ref={setElement}
            onKeyDown={composite.handleKeyDown}
          >
            {names.map(name => (
              <button key={name}>{name}</button>
            ))}
            {children}
          </div>
        );
      }
      await render(
        <Group names={['Outer one', 'Outer two']}>
          <Group names={['Inner one', 'Inner two']} />
        </Group>,
      );
      await click(button('Inner one'));
      await press.ArrowRight();
      expect(button('Inner two')).toHaveFocus();
      await press.Home();
      expect(button('Inner one')).toHaveFocus();
      expect(button('Outer one')).toHaveAttribute('tabindex', '0');
    });

    it('reports the item it moved to', async () => {
      const onNavigate = vi.fn();
      await render(
        <List
          orientation='horizontal'
          onNavigate={onNavigate}
        />,
      );
      button('One').focus();
      await press.ArrowRight();
      expect(onNavigate).toHaveBeenCalledExactlyOnceWith(button('Two'));
    });

    it('lets getNextItem take over a key or refuse it', async () => {
      const getNextItem = (event: CompositeKeyEvent, _target: HTMLElement, defaultNext: () => HTMLElement | null) => {
        if (event.key === 'ArrowRight') {
          return button('Three');
        }
        return event.key === 'ArrowLeft' ? null : defaultNext();
      };
      await render(
        <List
          orientation='horizontal'
          getNextItem={getNextItem}
        />,
      );
      button('One').focus();
      await press.ArrowRight();
      expect(button('Three')).toHaveFocus();
      await press.ArrowLeft();
      expect(button('Three')).toHaveFocus();
      await press.Home();
      expect(button('One')).toHaveFocus();
    });
  });

  describe('changing items', () => {
    it('moves focus to the nearest item when the focused item is removed', async () => {
      const { rerender } = await render(<List recoverFocus />);
      button('Two').focus();
      await rerender(
        <List
          recoverFocus
          items={[{ name: 'One' }, { name: 'Three' }]}
        />,
      );
      await act(async () => {});
      expect(button('Three')).toHaveFocus();
      expect(tabStops()).toEqual(['Three']);
    });

    it('does not move focus on removal unless asked', async () => {
      const { rerender } = await render(<List />);
      button('Two').focus();
      await rerender(<List items={[{ name: 'One' }, { name: 'Three' }]} />);
      await act(async () => {});
      expect(document.body).toHaveFocus();
    });

    it('does not take focus when an unfocused active item is removed', async () => {
      const { rerender } = await render(<List recoverFocus />);
      await click(button('Two'));
      await click(query.textbox());
      await press.Tab();
      const focused = document.activeElement;
      await rerender(
        <List
          recoverFocus
          items={[{ name: 'One' }, { name: 'Three' }]}
        />,
      );
      await act(async () => {});
      expect(focused).toHaveFocus();
      expect(tabStops()).toEqual(['Three']);
    });

    it('moves the tab stop when the active item becomes disabled', async () => {
      const { rerender } = await render(<List />);
      await rerender(<List items={[{ name: 'One', disabled: true }, { name: 'Two' }, { name: 'Three' }]} />);
      expect(tabStops()).toEqual(['Two']);
    });

    it('tabs back to a neighbour after the active item was removed', async () => {
      const { rerender } = await render(<List />);
      await click(button('Two'));
      await focus(query.textbox());
      await rerender(<List items={[{ name: 'One' }, { name: 'Three' }]} />);
      await act(async () => {});
      await press.ShiftTab();
      expect(button('Three')).toHaveFocus();
    });

    it('does not take focus when turned back on after focus left', async () => {
      const { rerender } = await render(<List recoverFocus />);
      await click(button('Two'));
      await rerender(
        <List
          recoverFocus
          enabled={false}
        />,
      );
      const input = query.textbox();
      input.focus();
      await rerender(<List recoverFocus />);
      await act(async () => {});
      expect(input).toHaveFocus();
    });

    it('keeps the active item when turned off and on', async () => {
      const { rerender } = await render(<List />);
      await click(button('Two'));
      await rerender(<List enabled={false} />);
      await rerender(<List />);
      expect(tabStops()).toEqual(['Two']);
    });

    it('does not take focus when mounted again after a move', async () => {
      const view = (open: boolean) => (
        <>
          {open && <List recoverFocus />}
          <button>Outside</button>
        </>
      );
      const { rerender } = await render(view(true));
      await click(button('One'));
      await press.ArrowRight();
      await rerender(view(false));
      button('Outside').focus();
      await rerender(view(true));
      await act(async () => {});
      expect(button('Outside')).toHaveFocus();
    });

    it('keeps the active item when items are reordered', async () => {
      const { rerender } = await render(<List />);
      await click(button('Two'));
      await rerender(<List items={[{ name: 'Two' }, { name: 'One' }, { name: 'Three' }]} />);
      expect(tabStops()).toEqual(['Two']);
    });
  });

  describe('registered items', () => {
    function Item({ name }: { name: string }) {
      const ref = useCompositeItem();
      return <button ref={ref}>{name}</button>;
    }

    it('finds an item by its current value', async () => {
      function Valued({ value, selected }: { value: string; selected: string }) {
        const [element, setElement] = useState<HTMLElement | null>(null);
        const items = useCompositeItems();
        useComposite(element, {
          getItems: items.getItems,
          preferred: { key: selected, getItem: () => items.getItem(selected) },
        });
        return (
          <CompositeItemsContext.Provider value={items}>
            <div ref={setElement}>
              <ValuedItem
                name='One'
                value='one'
              />
              <ValuedItem
                name='Two'
                value={value}
              />
            </div>
          </CompositeItemsContext.Provider>
        );
      }
      function ValuedItem({ name, value }: { name: string; value: string }) {
        const ref = useCompositeItem(value);
        return <button ref={ref}>{name}</button>;
      }
      const { rerender } = await render(
        <Valued
          value='two'
          selected='two'
        />,
      );
      expect(tabStops()).toEqual(['Two']);
      await rerender(
        <Valued
          value='renamed'
          selected='one'
        />,
      );
      expect(tabStops()).toEqual(['One']);
      await rerender(
        <Valued
          value='renamed'
          selected='renamed'
        />,
      );
      expect(tabStops()).toEqual(['Two']);
    });

    function Group({ names }: { names: string[] }) {
      const [element, setElement] = useState<HTMLElement | null>(null);
      const items = useCompositeItems();
      const composite = useComposite(element, { getItems: items.getItems, orientation: 'horizontal' });
      return (
        <CompositeItemsContext.Provider value={items}>
          {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Test host; the keys come from the focusable items inside it. */}
          <div
            ref={setElement}
            onKeyDown={composite.handleKeyDown}
          >
            {names.map(name => (
              <Item
                key={name}
                name={name}
              />
            ))}
          </div>
        </CompositeItemsContext.Provider>
      );
    }

    it('has a tab stop on the first commit', () => {
      renderFirstFrame(<Group names={['One', 'Two']} />);
      expect(tabStops()).toEqual(['One']);
    });

    it('follows document order when an item mounts in the middle', async () => {
      const { rerender } = await render(<Group names={['One', 'Three']} />);
      await rerender(<Group names={['One', 'Two', 'Three']} />);
      button('One').focus();
      await press.ArrowRight();
      expect(button('Two')).toHaveFocus();
    });

    it('follows document order when items are reordered', async () => {
      const { rerender } = await render(<Group names={['One', 'Two', 'Three']} />);
      await rerender(<Group names={['Three', 'Two', 'One']} />);
      button('Three').focus();
      await press.ArrowRight();
      expect(button('Two')).toHaveFocus();
    });

    it('forgets an item that unmounts', async () => {
      const { rerender } = await render(<Group names={['One', 'Two', 'Three']} />);
      await rerender(<Group names={['One', 'Three']} />);
      button('One').focus();
      await press.ArrowRight();
      expect(button('Three')).toHaveFocus();
    });

    it('keeps an unregistered control out of navigation', async () => {
      function Mixed() {
        const [element, setElement] = useState<HTMLElement | null>(null);
        const items = useCompositeItems();
        const composite = useComposite(element, { getItems: items.getItems, orientation: 'horizontal' });
        return (
          <CompositeItemsContext.Provider value={items}>
            {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Test host; the keys come from the focusable items inside it. */}
            <div
              ref={setElement}
              onKeyDown={composite.handleKeyDown}
            >
              <Item name='One' />
              <button>Other</button>
              <Item name='Two' />
            </div>
          </CompositeItemsContext.Provider>
        );
      }
      await render(<Mixed />);
      expect(button('Other')).not.toHaveAttribute('tabindex');
      button('One').focus();
      await press.ArrowRight();
      expect(button('Two')).toHaveFocus();
    });
  });

  describe('tabindex ownership', () => {
    it('restores original tabindexes when disabled', async () => {
      function Host({ enabled }: { enabled: boolean }) {
        const [element, setElement] = useState<HTMLElement | null>(null);
        useComposite(element, {
          enabled,
          getItems: () => Array.from(element?.querySelectorAll<HTMLElement>('button') ?? []),
        });
        return (
          <div ref={setElement}>
            <button tabIndex={-1}>One</button>
            <button>Two</button>
          </div>
        );
      }
      const { rerender } = await render(<Host enabled />);
      expect(button('One')).toHaveAttribute('tabindex', '0');
      expect(button('Two')).toHaveAttribute('tabindex', '-1');
      await rerender(<Host enabled={false} />);
      expect(button('One')).toHaveAttribute('tabindex', '-1');
      expect(button('Two')).not.toHaveAttribute('tabindex');
    });
  });
});
