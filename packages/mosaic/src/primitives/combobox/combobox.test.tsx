import { cleanup, screen } from '@testing-library/react';
import { createRef, StrictMode, Suspense, useDeferredValue, useState, useTransition } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  clear,
  click,
  expectAccessible,
  focus,
  hover,
  press,
  query,
  render,
  type,
  waitFor,
} from '../../__tests__/testing';
import { Combobox, type ComboboxTriggerProps } from './index';

afterEach(() => cleanup());

const fruits = [
  { value: 'apple', label: 'Apple' },
  { value: 'banana', label: 'Banana' },
  { value: 'cherry', label: 'Cherry' },
  { value: 'date', label: 'Date' },
];

describe('Combobox', () => {
  it('keeps selection aligned through repeated reordering, removal, and remounting in Strict Mode', async () => {
    const onValueChange = vi.fn();
    function Fixture({ items, value }: { items: typeof fruits; value: string }) {
      return (
        <StrictMode>
          <Combobox.Root
            value={value}
            onValueChange={onValueChange}
          >
            <Combobox.Input aria-label='Fruit' />
            <Combobox.Trigger aria-label='Toggle' />
            <Combobox.List>
              {items.map(item => (
                <Combobox.Item
                  key={item.value}
                  value={item.value}
                  label={item.label}
                >
                  {item.label}
                </Combobox.Item>
              ))}
            </Combobox.List>
          </Combobox.Root>
        </StrictMode>
      );
    }
    const { rerender } = await render(
      <Fixture
        items={fruits}
        value='banana'
      />,
    );
    for (let cycle = 0; cycle < 5; cycle++) {
      for (const items of [fruits, [...fruits].reverse(), fruits.filter(item => item.value !== 'banana'), fruits]) {
        await rerender(
          <Fixture
            items={items}
            value='banana'
          />,
        );
        await click(query.button('Toggle'));
        const banana = query.option.maybe('Banana');
        if (banana) {
          expect(banana).toHaveAttribute('data-active');
          expect(banana).toHaveAttribute('aria-selected', 'true');
        } else {
          expect(query.option.all().every(option => option.getAttribute('aria-selected') === 'false')).toBe(true);
        }
        await click(query.button('Toggle'));
      }
      await rerender(
        <Fixture
          items={fruits.filter(item => item.value !== 'banana')}
          value='cherry'
        />,
      );
      await click(query.button('Toggle'));
      expect(query.option('Cherry')).toHaveAttribute('data-active');
      await click(query.button('Toggle'));
    }
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('forwards the arrow ref without requiring a floating context prop', async () => {
    const ref = createRef<SVGSVGElement>();
    const { unmount } = await render(
      <Combobox.Root defaultOpen>
        <Combobox.Input aria-label='Fruit' />
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.Arrow
              ref={ref}
              data-testid='arrow'
            />
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Root>,
    );
    await waitFor(() => expect(ref.current).toBe(screen.getByTestId('arrow')));
    expect(ref.current).toHaveAttribute('data-side', 'bottom');
    unmount();
    expect(ref.current).toBeNull();
  });

  it.each(['banana', 'cherry'])('handles option removal with %s selected', async selected => {
    function Fixture({ showBanana, value = 'banana' }: { showBanana: boolean; value?: string }) {
      return (
        <Combobox.Root value={value}>
          <Combobox.Input aria-label='Fruit' />
          <Combobox.Trigger aria-label='Open' />
          <Combobox.List>
            <Combobox.Item value='apple'>Apple</Combobox.Item>
            {showBanana && <Combobox.Item value='banana'>Banana</Combobox.Item>}
            <Combobox.Item value='cherry'>Cherry</Combobox.Item>
          </Combobox.List>
        </Combobox.Root>
      );
    }
    const { rerender } = await render(<Fixture showBanana />);
    await rerender(
      <Fixture
        showBanana={false}
        value={selected}
      />,
    );
    await click(query.button('Open'));
    const cherry = query.option('Cherry');
    if (selected === 'cherry') {
      expect(cherry).toHaveAttribute('data-active');
      expect(cherry).toHaveAttribute('aria-selected', 'true');
    } else {
      expect(cherry).not.toHaveAttribute('data-active');
    }
  });

  describe('ItemIndicator', () => {
    function Fixture({ keepMounted }: { keepMounted?: boolean }) {
      return (
        <Combobox.Root defaultValue='banana'>
          <Combobox.Input aria-label='Fruit' />
          <Combobox.Trigger aria-label='Open' />
          <Combobox.List>
            {fruits.map(fruit => (
              <Combobox.Item
                key={fruit.value}
                value={fruit.value}
                label={fruit.label}
              >
                {fruit.label}
                <Combobox.ItemIndicator
                  data-testid={`indicator-${fruit.value}`}
                  keepMounted={keepMounted}
                />
              </Combobox.Item>
            ))}
          </Combobox.List>
        </Combobox.Root>
      );
    }

    it('renders only inside the selected item, hidden from assistive technology', async () => {
      await render(<Fixture />);
      await click(query.button('Open'));

      expect(screen.queryByTestId('indicator-apple')).not.toBeInTheDocument();
      expect(screen.getByTestId('indicator-banana')).toHaveAttribute('aria-hidden', 'true');
    });

    it('renders in every item with keepMounted, marking only the selected one', async () => {
      await render(<Fixture keepMounted />);
      await click(query.button('Open'));

      expect(screen.getByTestId('indicator-apple')).not.toHaveAttribute('data-selected');
      expect(screen.getByTestId('indicator-apple')).toHaveAttribute('aria-hidden', 'true');
      expect(screen.getByTestId('indicator-banana')).toHaveAttribute('data-selected', '');
    });

    it('moves to the item the user picks', async () => {
      await render(<Fixture />);
      await click(query.button('Open'));
      await click(query.option('Cherry'));
      await click(query.button('Open'));

      expect(screen.queryByTestId('indicator-banana')).not.toBeInTheDocument();
      expect(screen.getByTestId('indicator-cherry')).toBeInTheDocument();
    });
  });

  it('requires an item around the selection indicator', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<Combobox.ItemIndicator />)).rejects.toThrow('Must be rendered inside <Combobox.Item>.');
  });

  it('measures a custom popup anchor while keeping keyboard focus on the input', async () => {
    const anchor = document.createElement('div');
    document.body.append(anchor);
    const measureAnchor = vi.spyOn(anchor, 'getBoundingClientRect');

    function AnchoredCombobox({ anchor }: { anchor?: HTMLElement }) {
      return (
        <Combobox.Root>
          <Combobox.Input aria-label='Fruit' />
          <Combobox.Positioner anchor={anchor}>
            <Combobox.Popup>
              <Combobox.Item value='apple'>Apple</Combobox.Item>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Root>
      );
    }

    const { rerender } = await render(<AnchoredCombobox anchor={anchor} />);
    const input = query.combobox('Fruit');
    await type('a', input);

    await waitFor(() => expect(measureAnchor).toHaveBeenCalled());
    await press.ArrowDown();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-controls', query.listbox().id);

    const measureInput = vi.spyOn(input, 'getBoundingClientRect');
    await rerender(<AnchoredCombobox />);
    await waitFor(() => expect(measureInput).toHaveBeenCalled());
    expect(input).toHaveFocus();
    anchor.remove();
  });

  describe('input group', () => {
    function GroupedCombobox({ anchor }: { anchor?: HTMLElement }) {
      return (
        <Combobox.Root>
          <Combobox.InputGroup data-testid='group'>
            <Combobox.Input aria-label='Fruit' />
            <span data-testid='end'>kg</span>
          </Combobox.InputGroup>
          <Combobox.Positioner anchor={anchor}>
            <Combobox.Popup>
              <Combobox.Item value='apple'>Apple</Combobox.Item>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Root>
      );
    }

    it('positions the popup against the group', async () => {
      await render(<GroupedCombobox />);
      const measureGroup = vi.spyOn(screen.getByTestId('group'), 'getBoundingClientRect');

      await type('a', query.combobox('Fruit'));

      await waitFor(() => expect(measureGroup).toHaveBeenCalled());
    });

    it('lets an explicit anchor win over the group', async () => {
      const anchor = document.createElement('div');
      document.body.append(anchor);
      const measureAnchor = vi.spyOn(anchor, 'getBoundingClientRect');
      await render(<GroupedCombobox anchor={anchor} />);
      const measureGroup = vi.spyOn(screen.getByTestId('group'), 'getBoundingClientRect');

      await type('a', query.combobox('Fruit'));

      await waitFor(() => expect(measureAnchor).toHaveBeenCalled());
      expect(measureGroup).not.toHaveBeenCalled();
      anchor.remove();
    });

    it('stays open when the group padding or an end slot is pressed', async () => {
      await render(<GroupedCombobox />);
      const input = query.combobox('Fruit');
      await type('a', input);

      await click(screen.getByTestId('group'));
      await click(screen.getByTestId('end'));
      expect(input).toHaveAttribute('aria-expanded', 'true');

      await click(document.body);
      expect(input).toHaveAttribute('aria-expanded', 'false');
    });

    it('leaves an inline list working inside a group', async () => {
      const onValueChange = vi.fn();
      await render(
        <Combobox.Root
          inline
          open
          onValueChange={onValueChange}
        >
          <Combobox.InputGroup data-testid='group'>
            <Combobox.Input aria-label='Fruit' />
          </Combobox.InputGroup>
          <Combobox.List>
            <Combobox.Item value='apple'>Apple</Combobox.Item>
          </Combobox.List>
        </Combobox.Root>,
      );

      await click(screen.getByTestId('group'));
      await click(query.option('Apple'));

      expect(onValueChange).toHaveBeenCalledWith('apple');
    });
  });

  it('toggles from a popup button while keeping focus on the input', async () => {
    const triggerProps: ComboboxTriggerProps = { 'aria-label': 'Toggle fruit options' };
    const onOpenChange = vi.fn();
    await render(
      <Combobox.Root onOpenChange={onOpenChange}>
        <Combobox.Input placeholder='Search fruits...' />
        <Combobox.Trigger {...triggerProps} />
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.Item value='apple'>Apple</Combobox.Item>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Root>,
    );

    const input = query.combobox();
    const trigger = query.button('Toggle fruit options');
    expect(trigger).toHaveAttribute('tabindex', '-1');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await click(trigger);

    const listbox = query.listbox();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-controls', listbox.id);
    expect(input).toHaveFocus();

    await click(trigger);

    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(input).toHaveFocus();
  });

  it('opens on an input click only when asked to', async () => {
    function Fixture({ openOnInputClick }: { openOnInputClick?: boolean }) {
      return (
        <Combobox.Root openOnInputClick={openOnInputClick}>
          <Combobox.Input aria-label='Fruit' />
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.Item value='apple'>Apple</Combobox.Item>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Root>
      );
    }
    const { rerender } = await render(<Fixture />);

    await click(query.combobox('Fruit'));
    expect(query.listbox.maybe()).toBeNull();

    await rerender(<Fixture openOnInputClick />);
    await click(query.combobox('Fruit'));
    expect(query.listbox()).toBeInTheDocument();
  });

  it('holds options during exit and shows updated options when reopened', async () => {
    function Fixture({ open, label }: { open: boolean; label: string }) {
      return (
        <Combobox.Root open={open}>
          <Combobox.Input aria-label='Fruit' />
          <Combobox.Positioner>
            <Combobox.Popup data-testid='combobox-popup'>
              <Combobox.Item value={label}>{label}</Combobox.Item>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Root>
      );
    }

    const { rerender } = await render(
      <Fixture
        open
        label='Apple'
      />,
    );
    const popup = screen.getByTestId('combobox-popup');
    Object.defineProperty(popup, 'getAnimations', {
      value: () => [{ finished: new Promise<void>(() => {}) }],
    });

    await rerender(
      <Fixture
        open={false}
        label='Banana'
      />,
    );

    expect(popup).toHaveAttribute('data-closed', '');
    expect(popup).toHaveTextContent('Apple');
    expect(popup).not.toHaveTextContent('Banana');

    await rerender(
      <Fixture
        open
        label='Banana'
      />,
    );

    expect(popup).toHaveAttribute('data-open', '');
    expect(query.option('Banana')).toBeInTheDocument();
    expect(popup).not.toHaveTextContent('Apple');
  });

  it('moves the highlight with the arrow keys right after typing opens a popup', async () => {
    await render(
      <Combobox.Root>
        <Combobox.Input aria-label='Fruit' />
        <Combobox.Positioner>
          <Combobox.Popup>
            {fruits.map(fruit => (
              <Combobox.Item
                key={fruit.value}
                value={fruit.value}
                label={fruit.label}
              >
                {fruit.label}
              </Combobox.Item>
            ))}
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Root>,
    );

    await type('a', query.combobox('Fruit'));
    await press.ArrowDown();

    expect(query.option('Banana')).toHaveAttribute('data-active');
  });

  it('moves the highlight with the arrow keys right after typing shows an inline list', async () => {
    function Fixture() {
      const [query, setQuery] = useState('');
      return (
        <Combobox.Root
          inline
          open={query !== ''}
          inputValue={query}
          onInputValueChange={setQuery}
        >
          <Combobox.Input aria-label='Fruit' />
          {query ? (
            <Combobox.List>
              {fruits.map(fruit => (
                <Combobox.Item
                  key={fruit.value}
                  value={fruit.value}
                  label={fruit.label}
                >
                  {fruit.label}
                </Combobox.Item>
              ))}
            </Combobox.List>
          ) : null}
        </Combobox.Root>
      );
    }
    await render(<Fixture />);

    await type('a', query.combobox('Fruit'));
    await press.ArrowDown();

    expect(query.option('Banana')).toHaveAttribute('data-active');
  });

  describe('selection-only input', () => {
    it('keeps focus on the input as the active option changes and the popup closes', async () => {
      await render(<SelectionOnly />);
      const input = query.combobox('Fruit');
      await press.Tab();
      expect(input).toHaveFocus();

      await press.ArrowDown();
      expect(input).toHaveAttribute('aria-expanded', 'true');
      expect(input).toHaveAttribute('aria-controls', query.listbox().id);
      expect(input).toHaveAttribute('aria-activedescendant', query.option('Apple').id);
      expect(input).toHaveFocus();

      await press.ArrowDown();
      expect(input).toHaveAttribute('aria-activedescendant', query.option('Banana').id);
      expect(input).toHaveFocus();

      await press.ArrowUp();
      expect(input).toHaveAttribute('aria-activedescendant', query.option('Apple').id);
      expect(input).toHaveFocus();

      await press.Escape();
      expect(input).toHaveAttribute('aria-expanded', 'false');
      expect(input).not.toHaveAttribute('aria-activedescendant');
      expect(input).toHaveFocus();
    });

    it('keeps the selected option when hover and keyboard highlight move', async () => {
      await render(<SelectionOnly />);
      const trigger = query.button('Show fruits');
      await click(trigger);
      await click(query.option('Banana'));
      await click(trigger);
      await hover(query.option('Cherry'));
      expect(query.option('Cherry')).toHaveAttribute('data-active');
      expect(query.option('Banana')).toHaveAttribute('aria-selected', 'true');
      expect(query.option('Cherry')).toHaveAttribute('aria-selected', 'false');
      await press.ArrowDown();
      expect(query.option('Date')).toHaveAttribute('data-active');
      expect(query.option('Banana')).toHaveAttribute('aria-selected', 'true');
    });
    function SelectionOnly({ onValueChange }: { onValueChange?: (value: string | null) => void }) {
      return (
        <Combobox.Root
          onValueChange={onValueChange}
          items={fruits}
          itemToStringLabel={fruit => fruit.label}
        >
          <Combobox.Input aria-label='Fruit' />
          <Combobox.Trigger aria-label='Show fruits' />
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.Collection>
                {(fruit: (typeof fruits)[number]) => (
                  <Combobox.Item
                    key={fruit.value}
                    value={fruit.value}
                    label={fruit.label}
                  >
                    {fruit.label}
                  </Combobox.Item>
                )}
              </Combobox.Collection>
            </Combobox.Popup>
          </Combobox.Positioner>
          <button type='button'>Outside</button>
        </Combobox.Root>
      );
    }

    it.each(['escape', 'outside', 'tab', 'trigger'])('restores the selection when dismissed with %s', async method => {
      const onValueChange = vi.fn();
      await render(<SelectionOnly onValueChange={onValueChange} />);
      const input = query.combobox();
      const trigger = query.button('Show fruits');
      const outside = query.button('Outside');
      await click(trigger);
      await click(query.option('Apple'));
      await type(' not a fruit', input);
      expect(onValueChange).toHaveBeenCalledExactlyOnceWith('apple');

      if (method === 'escape') {
        await press.Escape();
      } else if (method === 'outside') {
        await click(outside);
      } else if (method === 'tab') {
        await press.Tab();
      } else {
        await click(trigger);
      }

      await waitFor(() => expect(input).toHaveValue('Apple'));
      expect(input).toHaveAttribute('aria-expanded', 'false');
      expect(onValueChange).toHaveBeenCalledExactlyOnceWith('apple');
    });

    it('discards unmatched text when there is no selection', async () => {
      const onValueChange = vi.fn();
      await render(<SelectionOnly onValueChange={onValueChange} />);
      const input = query.combobox();
      await type('not a fruit', input);
      await press.Escape();
      expect(input).toHaveValue('');
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('keeps the selected label on reopen', async () => {
      await render(<SelectionOnly />);
      const trigger = query.button('Show fruits');
      await click(trigger);
      await click(query.option('Banana'));
      await click(trigger);
      expect(query.combobox()).toHaveValue('Banana');
      expect(query.option('Banana')).toHaveAttribute('data-selected', '');
      await press.Escape();
      expect(query.combobox()).toHaveValue('Banana');
    });

    it('shows all options on reopen and filters only after editing the selected label', async () => {
      await render(<SelectionOnly />);
      const input = query.combobox();
      const trigger = query.button('Show fruits');
      await type('Ban', input);
      expect(query.option.all()).toHaveLength(1);
      await click(query.option('Banana'));
      await click(trigger);
      expect(input).toHaveValue('Banana');
      expect(query.option.all()).toHaveLength(4);
      expect(query.option('Banana')).toHaveAttribute('data-active');
      await focus(input);
      await press('a', { ctrlKey: true });
      await type('Cherry');
      expect(query.option.all()).toHaveLength(1);
      await press.Escape();
      expect(input).toHaveValue('Banana');
      await press.ArrowDown();
      expect(query.option.all()).toHaveLength(4);
    });

    it('keeps the popup open when the search is cleared', async () => {
      await render(<SelectionOnly />);
      const input = query.combobox();
      await type('a', input);
      await clear(input);
      expect(input).toHaveValue('');
      expect(input).toHaveAttribute('aria-expanded', 'true');
    });

    it.each(['backspace', 'clear'])('clears the selection when the input is emptied with %s', async method => {
      const onValueChange = vi.fn();
      await render(<SelectionOnly onValueChange={onValueChange} />);
      const input = query.combobox();
      await click(query.button('Show fruits'));
      await click(query.option('Banana'));
      if (method === 'backspace') {
        await press.End();
        await type('\b\b\b\b\b\b');
      } else {
        await clear(input);
      }
      expect(onValueChange).toHaveBeenLastCalledWith(null);
      expect(query.option('Banana')).toHaveAttribute('aria-selected', 'false');
      await press.Escape();
      expect(input).toHaveValue('');
      await press.ArrowDown();
      expect(query.option.all()).toHaveLength(4);
      expect(query.option('Banana')).not.toHaveAttribute('data-selected');
    });

    it('resets a separate popup search without clearing its selection', async () => {
      function Picker() {
        const [open, setOpen] = useState(false);
        const [value, setValue] = useState<string | null>('apple');
        return (
          <Combobox.Root
            inline
            open={open}
            onOpenChange={setOpen}
            value={value}
            onValueChange={setValue}
            items={fruits}
            itemToStringLabel={fruit => fruit.label}
          >
            <button
              type='button'
              onClick={() => setOpen(!open)}
            >
              {value}
            </button>
            {open && (
              <>
                <Combobox.Input aria-label='Search fruit' />
                <Combobox.List>
                  <Combobox.Collection>
                    {(fruit: (typeof fruits)[number]) => (
                      <Combobox.Item
                        key={fruit.value}
                        value={fruit.value}
                        label={fruit.label}
                      >
                        {fruit.label}
                      </Combobox.Item>
                    )}
                  </Combobox.Collection>
                </Combobox.List>
              </>
            )}
          </Combobox.Root>
        );
      }
      await render(<Picker />);
      await click(query.button('apple'));
      expect(query.combobox()).toHaveValue('');
      await type('Ban', query.combobox());
      await click(query.option('Banana'));
      await click(query.button('banana'));
      expect(query.combobox()).toHaveValue('');
      expect(query.option.all()).toHaveLength(4);
      expect(query.option('Banana')).toHaveAttribute('data-selected');
      await type('Cher', query.combobox());
      await clear(query.combobox());
      expect(query.option('Banana')).toHaveAttribute('aria-selected', 'true');
      await click(query.button('banana'));
      await click(query.button('banana'));
      expect(query.combobox()).toHaveValue('');
      expect(query.option('Banana')).toHaveAttribute('data-selected');
    });

    it.each([true, false])('respects a controlled clearing request when accepted=%s', async accept => {
      const onValueChange = vi.fn();
      function Controlled() {
        const [value, setValue] = useState<string | null>('apple');
        return (
          <Combobox.Root
            value={value}
            defaultInputValue='Apple'
            onValueChange={next => {
              onValueChange(next);
              if (accept) {
                setValue(next);
              }
            }}
          >
            <Combobox.Input aria-label='Fruit' />
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Item
                  value='apple'
                  label='Apple'
                >
                  Apple
                </Combobox.Item>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Root>
        );
      }
      await render(<Controlled />);
      const input = query.combobox();
      await clear(input);
      expect(onValueChange).toHaveBeenLastCalledWith(null);
      expect(query.option('Apple')).toHaveAttribute('aria-selected', String(!accept));
      await press.Escape();
      expect(input).toHaveValue(accept ? '' : 'Apple');
    });

    it('restores a controlled selection and query when the parent closes the popup', async () => {
      const onValueChange = vi.fn();
      function Controlled({ open }: { open: boolean }) {
        const [query, setQuery] = useState('');
        return (
          <Combobox.Root
            open={open}
            value='apple'
            inputValue={query}
            onInputValueChange={setQuery}
            onValueChange={onValueChange}
          >
            <Combobox.Input aria-label='Fruit' />
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Item
                  value='apple'
                  label='Apple'
                >
                  Apple
                </Combobox.Item>
                <Combobox.Item
                  value='banana'
                  label='Banana'
                >
                  Banana
                </Combobox.Item>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Root>
        );
      }

      const { rerender } = await render(<Controlled open />);
      const input = query.combobox();
      await type('banana', input);
      await click(query.option('Banana'));
      expect(onValueChange).toHaveBeenCalledExactlyOnceWith('banana');
      await rerender(<Controlled open={false} />);
      expect(input).toHaveValue('Apple');
    });
  });
});

describe('Combobox.Empty', () => {
  type Fruit = (typeof fruits)[number];

  function FruitOption({ fruit }: { fruit: Fruit }) {
    return (
      <Combobox.Item
        key={fruit.value}
        value={fruit.value}
        label={fruit.label}
      >
        {fruit.label}
      </Combobox.Item>
    );
  }

  it('announces the empty message in a region that stays mounted while filtering', async () => {
    await render(
      <Combobox.Root
        items={fruits}
        itemToStringLabel={fruit => fruit.label}
      >
        <Combobox.Input aria-label='Fruit' />
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.Empty>No fruit found</Combobox.Empty>
            <Combobox.Collection>
              {(fruit: Fruit) => (
                <FruitOption
                  key={fruit.value}
                  fruit={fruit}
                />
              )}
            </Combobox.Collection>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Root>,
    );
    const input = query.combobox('Fruit');

    await type('an', input);
    const status = query.status();
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveAttribute('aria-atomic', 'true');
    expect(status).toBeEmptyDOMElement();
    expect(query.option.all()).toHaveLength(1);

    expect(input).toHaveAttribute('aria-activedescendant', query.option('Banana').id);
    await type('zzz');
    expect(input).toHaveFocus();
    expect(input).not.toHaveAttribute('aria-activedescendant');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(query.status()).toBe(status);
    expect(status).toHaveTextContent('No fruit found');

    await clear(input);
    await type('e', input);
    expect(query.status()).toBe(status);
    expect(status).toBeEmptyDOMElement();
    expect(query.option.all()).toHaveLength(3);
  });

  it('fills the region beside an inline list when the search matches nothing', async () => {
    const { container } = await render(
      <Combobox.Root
        inline
        open
        items={fruits}
        itemToStringLabel={fruit => fruit.label}
      >
        <Combobox.Input aria-label='Search fruit' />
        <Combobox.Empty>No fruit found</Combobox.Empty>
        <Combobox.List aria-label='Fruits'>
          <Combobox.Collection>
            {(fruit: Fruit) => (
              <FruitOption
                key={fruit.value}
                fruit={fruit}
              />
            )}
          </Combobox.Collection>
        </Combobox.List>
      </Combobox.Root>,
    );
    const status = query.status();
    expect(status).toBeEmptyDOMElement();
    expect(query.option.all()).toHaveLength(4);

    await type('zzz', query.combobox('Search fruit'));

    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(query.status()).toBe(status);
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('No fruit found');
    await expectAccessible(container);
  });

  it('always renders its children when the root has no items', async () => {
    await render(
      <Combobox.Root
        inline
        open
      >
        <Combobox.Input aria-label='Search fruit' />
        <Combobox.Empty>No fruit found</Combobox.Empty>
        <Combobox.List aria-label='Fruits'>
          <Combobox.Item value='apple'>Apple</Combobox.Item>
        </Combobox.List>
      </Combobox.Root>,
    );

    expect(query.status()).toHaveTextContent('No fruit found');
  });

  describe('when the region mounts with its message already shown', () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    function EmptyOnMount() {
      return (
        <Combobox.Root
          inline
          open
          items={[]}
          itemToStringLabel={(fruit: string) => fruit}
        >
          <Combobox.Input aria-label='Search fruit' />
          <Combobox.Empty>No fruit found</Combobox.Empty>
        </Combobox.Root>
      );
    }

    it('changes the text once after mount so screen readers announce it', async () => {
      vi.useFakeTimers();
      await render(<EmptyOnMount />);
      const status = query.status();

      expect(status.textContent).toBe('No fruit found⁠');

      vi.advanceTimersByTime(200);
      expect(status.textContent).toBe('No fruit found');
    });

    it('leaves the text alone on iOS', async () => {
      vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone');
      await render(<EmptyOnMount />);

      expect(query.status().textContent).toBe('No fruit found');
    });
  });
});

describe('Combobox option renders', () => {
  it('re-renders only the options whose highlight changes', async () => {
    const renders: string[] = [];
    function Fixture({ value }: { value: string }) {
      return (
        <Combobox.Root value={value}>
          <Combobox.Input aria-label='Fruit' />
          <Combobox.Trigger aria-label='Show fruits' />
          <Combobox.Positioner>
            <Combobox.Popup>
              {fruits.map(fruit => (
                <Combobox.Item
                  key={fruit.value}
                  value={fruit.value}
                  label={fruit.label}
                  render={props => {
                    renders.push(fruit.value);
                    return <div {...props} />;
                  }}
                >
                  {fruit.label}
                </Combobox.Item>
              ))}
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Root>
      );
    }
    const { rerender } = await render(<Fixture value='banana' />);
    await click(query.button('Show fruits'));
    expect(query.option('Banana')).toHaveAttribute('data-active');

    renders.length = 0;
    await press.ArrowDown();
    expect(query.option('Cherry')).toHaveAttribute('data-active');
    expect(query.combobox()).toHaveAttribute('aria-activedescendant', query.option('Cherry').id);
    expect(new Set(renders)).toEqual(new Set(['banana', 'cherry']));

    renders.length = 0;
    await hover(query.option('Apple'));
    expect(query.option('Apple')).toHaveAttribute('data-active');
    expect(new Set(renders)).toEqual(new Set(['cherry', 'apple']));

    await rerender(<Fixture value='cherry' />);
    expect(query.option('Cherry')).toHaveAttribute('aria-selected', 'true');
    expect(query.option('Banana')).toHaveAttribute('aria-selected', 'false');
  });
});

describe('Combobox selection in a transition', () => {
  const neverResolves = new Promise<never>(() => {});
  function Suspends(): never {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- Suspending is React's thrown-thenable protocol; `React.use()` needs React 19.
    throw neverResolves;
  }

  type HoverRender = { item: string; hovered: string | null; active: boolean };
  type ItemRender = { item: string; parentValue: string | null; selected: unknown };

  function Fixture({
    update = 'transition',
    onRenderItem,
    suspendSelected = false,
    hoverInTransition = false,
    onRenderHover,
    suspendWhenActive,
  }: {
    update?: 'transition' | 'deferred';
    onRenderItem?: (render: ItemRender) => void;
    suspendSelected?: boolean;
    hoverInTransition?: boolean;
    onRenderHover?: (render: HoverRender) => void;
    suspendWhenActive?: string;
  }) {
    const [value, setValue] = useState<string | null>(null);
    const deferredValue = useDeferredValue(value);
    const [isPending, startTransition] = useTransition();
    const [hovered, setHovered] = useState<string | null>(null);
    const [loadingMore, setLoadingMore] = useState(false);
    const [isLoadingMore, startLoadingMore] = useTransition();
    const parentValue = update === 'deferred' ? deferredValue : value;
    return (
      <>
        <button
          type='button'
          onClick={() => startLoadingMore(() => setLoadingMore(true))}
        >
          Load more
        </button>
        <p>{isLoadingMore ? 'Loading more' : 'Loaded'}</p>
        <Suspense fallback={<p>Loading more fallback</p>}>{loadingMore ? <Suspends /> : null}</Suspense>
        <Suspense fallback={<p>Loading</p>}>
          <p>{isPending || value !== deferredValue ? 'Pending' : 'Idle'}</p>
          <Combobox.Root
            open
            value={parentValue}
            onValueChange={next => (update === 'deferred' ? setValue(next) : startTransition(() => setValue(next)))}
          >
            <Combobox.Input aria-label='Fruit' />
            <Combobox.List>
              {fruits.map(fruit => (
                <Combobox.Item
                  key={fruit.value}
                  value={fruit.value}
                  label={fruit.label}
                  render={props => {
                    onRenderItem?.({ item: fruit.value, parentValue, selected: props['aria-selected'] });
                    const active = 'data-active' in props;
                    onRenderHover?.({ item: fruit.value, hovered, active });
                    return (
                      <div
                        {...props}
                        onMouseMove={
                          hoverInTransition
                            ? event =>
                                startTransition(() => {
                                  setHovered(fruit.value);
                                  props.onMouseMove?.(event);
                                })
                            : props.onMouseMove
                        }
                      >
                        {props.children}
                        {suspendSelected && props['aria-selected'] ? <Suspends /> : null}
                        {active && suspendWhenActive === fruit.value ? <Suspends /> : null}
                      </div>
                    );
                  }}
                >
                  {fruit.label}
                </Combobox.Item>
              ))}
            </Combobox.List>
          </Combobox.Root>
        </Suspense>
      </>
    );
  }

  describe.each(['transition', 'deferred'] as const)('when the parent updates the value with %s', update => {
    it('renders each option with the selection its parent passed down', async () => {
      const renders: ItemRender[] = [];
      await render(
        <Fixture
          update={update}
          onRenderItem={entry => renders.push(entry)}
        />,
      );

      await click(query.option('Banana'));

      await waitFor(() => expect(query.option('Banana')).toHaveAttribute('aria-selected', 'true'));
      expect(renders).not.toContainEqual({ item: 'banana', parentValue: 'banana', selected: false });
    });

    it('renders the new selection in the same render as its parent, with no second pass', async () => {
      const renders: ItemRender[] = [];
      await render(
        <Fixture
          update={update}
          onRenderItem={entry => renders.push(entry)}
        />,
      );

      await click(query.option('Banana'));

      await waitFor(() => expect(query.option('Banana')).toHaveAttribute('aria-selected', 'true'));
      expect(renders.filter(entry => entry.item === 'banana' && entry.parentValue === 'banana')).toEqual([
        { item: 'banana', parentValue: 'banana', selected: true },
      ]);
    });

    it('keeps the current options on screen while a selection suspends', async () => {
      await render(
        <Fixture
          update={update}
          suspendSelected
        />,
      );

      await click(query.option('Banana'));

      await waitFor(() => expect(query.text('Pending')).toBeInTheDocument());
      expect(query.text.maybe('Loading')).toBeNull();
      expect(query.option('Banana')).toHaveAttribute('aria-selected', 'false');
    });
  });

  it('moves the highlight with arrow keys while an unrelated transition is pending', async () => {
    await render(<Fixture />);

    await click(query.button('Load more'));
    await waitFor(() => expect(query.text('Loading more')).toBeInTheDocument());

    await click(query.combobox());
    await press.ArrowDown();
    await press.ArrowDown();

    const banana = query.option('Banana');
    expect(banana).toHaveAttribute('data-active');
    expect(query.combobox()).toHaveAttribute('aria-activedescendant', banana.id);
    expect(query.text('Loading more')).toBeInTheDocument();
  });

  it('renders the hovered option as active in the same render as a hover transition', async () => {
    const renders: HoverRender[] = [];
    await render(
      <Fixture
        hoverInTransition
        onRenderHover={entry => renders.push(entry)}
      />,
    );

    await hover(query.option('Banana'));

    await waitFor(() => expect(query.option('Banana')).toHaveAttribute('data-active'));
    expect(renders).not.toContainEqual({ item: 'banana', hovered: 'banana', active: false });
  });

  it('keeps the current options on screen while a hover transition suspends', async () => {
    await render(
      <Fixture
        hoverInTransition
        suspendWhenActive='banana'
      />,
    );

    await hover(query.option('Banana'));

    await waitFor(() => expect(query.text('Pending')).toBeInTheDocument());
    expect(query.text.maybe('Loading')).toBeNull();
    expect(query.option('Banana')).not.toHaveAttribute('data-active');
  });
});
