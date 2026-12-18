import { cleanup, screen } from '@testing-library/react';
import { createRef, Suspense, useDeferredValue, useState, useTransition } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, expectAccessible, focus, hover, press, query, render, tap, waitFor } from '../../../__tests__/testing';
import { Select, type SelectItem } from '../index';

afterEach(() => cleanup());

const fruits: SelectItem[] = [
  { label: 'Apple', value: 'apple' },
  { label: 'Banana', value: 'banana' },
  { label: 'Cherry', value: 'cherry' },
];

async function renderSelect(props: Partial<React.ComponentProps<typeof Select.Root>> = {}) {
  const { children, ...rest } = props as Record<string, unknown>;
  return render(
    <Select.Root
      items={fruits}
      alignItemWithTrigger={false}
      {...rest}
    >
      <Select.Trigger>
        <Select.Value
          data-testid='select-value'
          placeholder='Pick a fruit...'
        />
      </Select.Trigger>
      <Select.Positioner data-testid='select-positioner'>
        <Select.Popup data-testid='select-popup'>
          {fruits.map(({ label, value }) => (
            <Select.Item
              key={value}
              value={value}
              label={label}
            >
              {label}
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Positioner>
    </Select.Root>,
  );
}

describe('Select', () => {
  describe('ARIA attributes', () => {
    it('keeps the trigger/listbox aria-controls pairing intact when a custom id is passed to the positioner', async () => {
      await render(
        <Select.Root
          items={fruits}
          alignItemWithTrigger={false}
          defaultOpen
        >
          <Select.Trigger>
            <Select.Value placeholder='Pick a fruit...' />
          </Select.Trigger>
          <Select.Positioner
            id='consumer-custom-id'
            data-testid='select-positioner'
          >
            <Select.Popup data-testid='select-popup'>
              {fruits.map(({ label, value }) => (
                <Select.Item
                  key={value}
                  value={value}
                  label={label}
                >
                  {label}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );

      const trigger = query.combobox();
      const positioner = document.querySelector('[data-testid="select-positioner"]');

      // The listbox id is owned by floating-ui: a consumer-supplied id must not
      // override it, or the trigger's aria-controls pairing would silently break.
      expect(positioner).not.toHaveAttribute('id', 'consumer-custom-id');
      expect(trigger.getAttribute('aria-controls')).toBe(positioner?.getAttribute('id'));
    });
  });

  describe('items prop and label resolution', () => {
    it('shows placeholder when no value is selected', async () => {
      await renderSelect();
      const value = document.querySelector('[data-testid="select-value"]');
      expect(value?.textContent).toBe('Pick a fruit...');
    });

    it('shows placeholder when the controlled value is null', async () => {
      await renderSelect({ value: null });
      const value = document.querySelector('[data-testid="select-value"]');
      expect(value?.textContent).toBe('Pick a fruit...');
    });

    it('shows placeholder over a function child when no value is selected', async () => {
      await render(
        <Select.Root
          items={fruits}
          multiple
        >
          <Select.Trigger>
            <Select.Value
              data-testid='select-value'
              placeholder='Pick fruits...'
            >
              {(values: string[]) => `${values.length} fruits`}
            </Select.Value>
          </Select.Trigger>
        </Select.Root>,
      );
      const value = document.querySelector('[data-testid="select-value"]');
      expect(value?.textContent).toBe('Pick fruits...');
    });

    it('resolves label from items before options mount', async () => {
      await renderSelect({ defaultValue: 'banana' });
      const value = document.querySelector('[data-testid="select-value"]');
      expect(value?.textContent).toBe('Banana');
    });

    it('resolves label for controlled value from items', async () => {
      await renderSelect({ value: 'cherry' });
      const value = document.querySelector('[data-testid="select-value"]');
      expect(value?.textContent).toBe('Cherry');
    });

    it('falls back to raw value when no items provided', async () => {
      await render(
        <Select.Root
          defaultValue='banana'
          alignItemWithTrigger={false}
        >
          <Select.Trigger>
            <Select.Value
              data-testid='select-value'
              placeholder='Pick...'
            />
          </Select.Trigger>
          <Select.Positioner data-testid='select-positioner'>
            <Select.Popup data-testid='select-popup'>
              <Select.Item
                value='banana'
                label='Banana'
              >
                Banana
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );
      const value = document.querySelector('[data-testid="select-value"]');
      expect(value?.textContent).toBe('banana');
    });

    it('updates label after selection via option registry', async () => {
      // No items prop — labels only known once options mount
      await render(
        <Select.Root alignItemWithTrigger={false}>
          <Select.Trigger>
            <Select.Value
              data-testid='select-value'
              placeholder='Pick...'
            />
          </Select.Trigger>
          <Select.Positioner data-testid='select-positioner'>
            <Select.Popup data-testid='select-popup'>
              <Select.Item
                value='x'
                label='Special Item'
              >
                Special Item
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );

      await click(query.combobox());
      await click(query.text('Special Item'));

      const value = document.querySelector('[data-testid="select-value"]');
      expect(value?.textContent).toBe('Special Item');
    });
  });

  describe('open/close', () => {
    it('opens on trigger click', async () => {
      await renderSelect();

      const trigger = query.combobox();
      await click(trigger);

      expect(trigger).toHaveAttribute('data-open', '');
      expect(document.querySelector('[data-testid="select-popup"]')).toBeInTheDocument();
    });

    it('closes on Escape', async () => {
      await renderSelect({ defaultValue: 'banana' });
      const trigger = query.combobox();
      await press.Tab();
      await press.ArrowDown();
      expect(trigger).toHaveAttribute('aria-controls', query.listbox().id);
      const selected = query.option('Banana');
      await waitFor(() => expect(selected).toHaveFocus());
      expect(selected.closest('[inert], [aria-hidden="true"]')).toBeNull();

      await press.Escape();

      expect(trigger).toHaveAttribute('data-closed', '');
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(trigger).toHaveFocus();
    });

    it('calls onOpenChange when toggled', async () => {
      const onOpenChange = vi.fn();
      await renderSelect({ onOpenChange });

      const trigger = query.combobox();
      await click(trigger);

      expect(onOpenChange).toHaveBeenCalledWith(true);
    });
  });

  describe('selection', () => {
    it('selects option on click', async () => {
      const onValueChange = vi.fn();
      await renderSelect({ onValueChange });

      const trigger = query.combobox();
      await click(trigger);

      const option = query.text('Banana');
      await click(option);

      expect(onValueChange).toHaveBeenCalledWith('banana');
    });

    it('displays selected label in Value after selection', async () => {
      await renderSelect();

      await click(query.combobox());
      await click(query.text('Cherry'));

      const value = document.querySelector('[data-testid="select-value"]');
      expect(value?.textContent).toContain('Cherry');
    });
  });

  describe('controlled value', () => {
    it('does not display a stale label when the controlled parent rejects the change', async () => {
      // The parent keeps `value` pinned to 'apple' and ignores onValueChange,
      // so the displayed label must stay "Apple" even after clicking "Banana".
      await render(
        <Select.Root
          items={fruits}
          alignItemWithTrigger={false}
          value='apple'
          onValueChange={() => {}}
        >
          <Select.Trigger>
            <Select.Value
              data-testid='select-value'
              placeholder='Pick a fruit...'
            />
          </Select.Trigger>
          <Select.Positioner data-testid='select-positioner'>
            <Select.Popup data-testid='select-popup'>
              {fruits.map(({ label, value }) => (
                <Select.Item
                  key={value}
                  value={value}
                  label={label}
                >
                  {label}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );

      await click(query.combobox());
      await click(query.text('Banana'));

      const value = document.querySelector('[data-testid="select-value"]');
      expect(value?.textContent).toBe('Apple');
    });
  });

  describe('keyboard navigation', () => {
    it('navigates options with arrow keys', async () => {
      await renderSelect();

      const trigger = query.combobox();
      await click(trigger);
      await press.ArrowDown();

      const activeOption = document.querySelector('[role="option"][data-active]');
      expect(activeOption).toBeInTheDocument();
    });

    it.each(['ArrowDown', 'ArrowUp'] as const)(
      'opens from a focused trigger with %s and focuses the selected option',
      async key => {
        await renderSelect({ defaultValue: 'banana' });

        const trigger = query.combobox();
        trigger.focus();

        await press[key]();

        const options = query.option.all();
        expect(options[1]).toHaveAttribute('data-selected', '');
        await waitFor(() => expect(document.activeElement).toBe(options[1]));
        expect(options[1]).toHaveAttribute('data-active', '');
      },
    );
  });

  describe('item state attributes', () => {
    it('marks selected option with data-selected', async () => {
      await renderSelect({ defaultValue: 'banana', defaultOpen: true });

      const options = document.querySelectorAll('[role="option"]');
      expect(options[1]).toHaveAttribute('data-selected', '');
    });

    it('marks active option with data-active', async () => {
      await renderSelect();

      await click(query.combobox());
      await press.ArrowDown();

      const activeOption = document.querySelector('[role="option"][data-active]');
      expect(activeOption).toBeInTheDocument();
    });
  });

  describe('disabled item', () => {
    it('renders disabled option with data-disabled', async () => {
      await render(
        <Select.Root alignItemWithTrigger={false}>
          <Select.Trigger>
            <Select.Value
              data-testid='select-value'
              placeholder='Pick...'
            />
          </Select.Trigger>
          <Select.Positioner data-testid='select-positioner'>
            <Select.Popup data-testid='select-popup'>
              <Select.Item
                value='apple'
                label='Apple'
              >
                Apple
              </Select.Item>
              <Select.Item
                value='banana'
                label='Banana'
                disabled
              >
                Banana
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );

      await click(query.combobox());

      const disabledOption = query.text('Banana').closest("[role='option']");
      expect(disabledOption).toHaveAttribute('data-disabled', '');
      expect(disabledOption).toHaveAttribute('aria-disabled', 'true');
    });

    it('does not select disabled option on click', async () => {
      const onValueChange = vi.fn();
      await render(
        <Select.Root
          onValueChange={onValueChange}
          alignItemWithTrigger={false}
        >
          <Select.Trigger>
            <Select.Value
              data-testid='select-value'
              placeholder='Pick...'
            />
          </Select.Trigger>
          <Select.Positioner data-testid='select-positioner'>
            <Select.Popup data-testid='select-popup'>
              <Select.Item
                value='apple'
                label='Apple'
              >
                Apple
              </Select.Item>
              <Select.Item
                value='banana'
                label='Banana'
                disabled
              >
                Banana
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );

      await click(query.combobox());
      await click(query.text('Banana'));

      expect(onValueChange).not.toHaveBeenCalledWith('banana');
    });

    async function renderWithDisabled(onValueChange: (value: string) => void) {
      return render(
        <Select.Root
          onValueChange={onValueChange}
          alignItemWithTrigger={false}
        >
          <Select.Trigger>
            <Select.Value placeholder='Pick...' />
          </Select.Trigger>
          <Select.Positioner>
            <Select.Popup>
              <Select.Item
                value='apple'
                label='Apple'
              >
                Apple
              </Select.Item>
              <Select.Item
                value='banana'
                label='Banana'
                disabled
              >
                Banana
              </Select.Item>
              <Select.Item
                value='blueberry'
                label='Blueberry'
              >
                Blueberry
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );
    }

    it('reaches a disabled option with the arrow keys, and ignores Enter on it', async () => {
      const onValueChange = vi.fn();
      await renderWithDisabled(onValueChange);

      await focus(query.combobox());
      await press.ArrowDown();
      await waitFor(() => expect(document.activeElement).toBe(query.option('Apple')));
      await press.ArrowDown();
      expect(document.activeElement).toBe(query.option('Banana'));

      await press.Enter();
      expect(onValueChange).not.toHaveBeenCalled();
      expect(query.listbox()).toBeInTheDocument();
    });

    it('skips a disabled option when typing', async () => {
      await renderWithDisabled(vi.fn());

      await focus(query.combobox());
      await press.ArrowDown();
      await waitFor(() => expect(document.activeElement).toBe(query.option('Apple')));
      await press('b');

      expect(document.activeElement).toBe(query.option('Blueberry'));
    });
  });

  describe('ARIA roles and states', () => {
    it('options have role=option', async () => {
      await renderSelect({ defaultOpen: true });

      const options = query.option.all();
      expect(options).toHaveLength(3);
    });

    it('selected option has aria-selected=true', async () => {
      await renderSelect({ defaultValue: 'apple', defaultOpen: true });

      const options = query.option.all();
      expect(options[0]).toHaveAttribute('aria-selected', 'true');
      expect(options[1]).toHaveAttribute('aria-selected', 'false');
    });
  });

  describe('animation lifecycle', () => {
    it('positioner is not rendered when closed', async () => {
      await renderSelect();
      const positioner = document.querySelector('[data-testid="select-positioner"]');
      expect(positioner).not.toBeInTheDocument();
    });

    it('applies data-open on popup when open', async () => {
      await renderSelect();

      await click(query.combobox());

      const popup = document.querySelector('[data-testid="select-popup"]');
      expect(popup).toHaveAttribute('data-open', '');
    });

    it('positioner has data-side', async () => {
      await renderSelect();

      await click(query.combobox());

      const positioner = document.querySelector('[data-testid="select-positioner"]');
      expect(positioner).toHaveAttribute('data-side');
    });

    it('holds the options at their last frame while the popup exits', async () => {
      await renderSelect({ defaultValue: 'apple' });

      await click(query.combobox());
      const popup = screen.getByTestId('select-popup');
      Object.defineProperty(popup, 'getAnimations', {
        value: () => [{ finished: new Promise<void>(() => {}) }],
      });

      await click(query.option('Banana'));

      expect(popup).toHaveAttribute('data-closed', '');
      expect(screen.getByTestId('select-value')).toHaveTextContent('Banana');
      expect(query.option.hidden('Apple')).toHaveAttribute('data-selected', '');
      expect(query.option.hidden('Banana')).not.toHaveAttribute('data-selected');
    });
  });

  describe('controlled open', () => {
    it('respects controlled open prop', async () => {
      await renderSelect({ open: true });

      const positioner = document.querySelector('[data-testid="select-positioner"]');
      expect(positioner).toBeInTheDocument();
    });

    it('does not open when controlled open is false', async () => {
      await renderSelect({ open: false });

      await click(query.combobox());

      const positioner = document.querySelector('[data-testid="select-positioner"]');
      expect(positioner).not.toBeInTheDocument();
    });
  });

  describe('alignItemWithTrigger', () => {
    it('defaults to true', async () => {
      // Render without explicitly setting alignItemWithTrigger
      await render(
        <Select.Root
          items={fruits}
          defaultOpen
          defaultValue='banana'
        >
          <Select.Trigger>
            <Select.Value
              data-testid='select-value'
              placeholder='Pick...'
            />
          </Select.Trigger>
          <Select.Positioner data-testid='select-positioner'>
            <Select.Popup data-testid='select-popup'>
              {fruits.map(({ label, value }) => (
                <Select.Item
                  key={value}
                  value={value}
                  label={label}
                >
                  {label}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );

      // The positioner should render (alignItemWithTrigger doesn't prevent rendering)
      const positioner = document.querySelector('[data-testid="select-positioner"]');
      expect(positioner).toBeInTheDocument();
    });

    it('uses standard floating styles when disabled', async () => {
      await renderSelect({ alignItemWithTrigger: false });

      await click(query.combobox());

      const positioner = document.querySelector('[data-testid="select-positioner"]') as HTMLElement;
      // Standard Floating UI positioning uses position: absolute with transform
      expect(positioner.style.position).toBe('absolute');
    });
  });

  describe('alignItemWithTrigger positioning', () => {
    it('marks the positioner with data-side="none" and blocks page scrolling while open', async () => {
      await renderSelect({ alignItemWithTrigger: true, defaultValue: 'banana' });
      const trigger = query.combobox();
      trigger.getBoundingClientRect = () => new DOMRect(0, 300, 120, 32);

      await click(trigger);

      expect(screen.getByTestId('select-positioner')).toHaveAttribute('data-side', 'none');
      expect(document.body).toHaveStyle({ overflowY: 'hidden' });

      await press.Escape();
      await waitFor(() => expect(screen.queryByTestId('select-positioner')).not.toBeInTheDocument());
      expect(document.body).not.toHaveStyle({ overflowY: 'hidden' });
    });

    it('positions like a menu when nothing is selected', async () => {
      await renderSelect({ alignItemWithTrigger: true, value: null });

      await click(query.combobox());

      await waitFor(() => expect(screen.getByTestId('select-positioner')).toHaveAttribute('data-side', 'bottom'));
      expect(document.body).not.toHaveStyle({ overflowY: 'hidden' });
    });

    it('positions like a menu when opened by touch', async () => {
      await renderSelect({ alignItemWithTrigger: true });
      const trigger = query.combobox();

      await tap(trigger);

      expect(screen.getByTestId('select-positioner')).toHaveAttribute('data-side', 'bottom');
      expect(document.body).not.toHaveStyle({ overflowY: 'hidden' });
    });

    it('positions like a menu when the trigger hugs the viewport edge', async () => {
      await renderSelect({ alignItemWithTrigger: true, defaultValue: 'banana' });
      const trigger = query.combobox();
      // jsdom lays everything out at 0,0: as close to the top edge as it gets.
      expect(trigger.getBoundingClientRect().top).toBe(0);

      await click(trigger);

      await waitFor(() => expect(screen.getByTestId('select-positioner')).toHaveAttribute('data-side', 'bottom'));
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations when closed', async () => {
      const { container } = await render(
        <Select.Root
          items={fruits}
          alignItemWithTrigger={false}
        >
          <Select.Trigger aria-label='Fruit'>
            <Select.Value placeholder='Pick a fruit...' />
          </Select.Trigger>
          <Select.Positioner>
            <Select.Popup>
              {fruits.map(({ label, value }) => (
                <Select.Item
                  key={value}
                  value={value}
                  label={label}
                >
                  {label}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );
      await expectAccessible(container);
    });

    it('has no violations when open', async () => {
      await render(
        <Select.Root
          items={fruits}
          alignItemWithTrigger={false}
          defaultOpen
        >
          <Select.Trigger aria-label='Fruit'>
            <Select.Value placeholder='Pick a fruit...' />
          </Select.Trigger>
          <Select.Positioner>
            <Select.Popup>
              {fruits.map(({ label, value }) => (
                <Select.Item
                  key={value}
                  value={value}
                  label={label}
                >
                  {label}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );
      await expectAccessible(document.body);
    });

    it('has no violations with a selected value', async () => {
      const { container } = await render(
        <Select.Root
          items={fruits}
          alignItemWithTrigger={false}
          defaultValue='banana'
        >
          <Select.Trigger aria-label='Fruit'>
            <Select.Value placeholder='Pick a fruit...' />
          </Select.Trigger>
          <Select.Positioner>
            <Select.Popup>
              {fruits.map(({ label, value }) => (
                <Select.Item
                  key={value}
                  value={value}
                  label={label}
                >
                  {label}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );
      await expectAccessible(container);
    });
  });

  describe('item button type', () => {
    it('renders options with type="button" so they do not submit a wrapping form', async () => {
      await renderSelect({ defaultOpen: true });
      const options = query.option.all();
      expect(options).toHaveLength(3);
      for (const option of options) {
        expect(option).toHaveAttribute('type', 'button');
      }
    });
  });

  describe('Arrow', () => {
    it('forwards a ref to the arrow element', async () => {
      const ref = createRef<SVGSVGElement>();
      await render(
        <Select.Root
          items={fruits}
          alignItemWithTrigger={false}
        >
          <Select.Trigger>
            <Select.Value placeholder='Pick a fruit...' />
          </Select.Trigger>
          <Select.Positioner>
            <Select.Popup>
              <Select.Arrow ref={ref} />
              <Select.Item
                value='apple'
                label='Apple'
              >
                Apple
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );

      await click(query.combobox());

      expect(ref.current).toBeInstanceOf(SVGSVGElement);
    });
  });

  describe('Home/End navigation honors aria-disabled value', () => {
    it('treats aria-disabled="false" as enabled when pressing Home', async () => {
      await render(
        <Select.Root
          items={fruits}
          alignItemWithTrigger={false}
        >
          <Select.Trigger>
            <Select.Value
              data-testid='select-value'
              placeholder='Pick a fruit...'
            />
          </Select.Trigger>
          <Select.Positioner data-testid='select-positioner'>
            <Select.Popup data-testid='select-popup'>
              <Select.Item
                value='apple'
                label='Apple'
                aria-disabled={false}
              >
                Apple
              </Select.Item>
              <Select.Item
                value='banana'
                label='Banana'
              >
                Banana
              </Select.Item>
              <Select.Item
                value='cherry'
                label='Cherry'
              >
                Cherry
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );

      await click(query.combobox());
      await press.Home();

      const options = query.option.all();
      expect(options[0]).toHaveAttribute('aria-disabled', 'false');
      expect(options[0]).toHaveAttribute('data-active');
    });
  });

  describe('multiple', () => {
    async function renderMultiple(
      props: Omit<React.ComponentProps<typeof Select.Root>, 'multiple' | 'children'> & {
        value?: string[];
        defaultValue?: string[];
        onValueChange?: (value: string[]) => void;
        renderValue?: (value: string[]) => React.ReactNode;
        disabledValue?: string;
        maxSelected?: number;
      },
    ) {
      const { renderValue, disabledValue, ...rootProps } = props;
      return render(
        <Select.Root
          items={fruits}
          alignItemWithTrigger={false}
          {...rootProps}
          multiple
        >
          <Select.Trigger>
            <Select.Value
              data-testid='select-value'
              placeholder='Pick fruits...'
            >
              {renderValue}
            </Select.Value>
          </Select.Trigger>
          <Select.Positioner data-testid='select-positioner'>
            <Select.Popup data-testid='select-popup'>
              {fruits.map(({ label, value }) => (
                <Select.Item
                  key={value}
                  value={value}
                  label={label}
                  disabled={value === disabledValue}
                >
                  {label}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );
    }

    function valueText() {
      return document.querySelector('[data-testid="select-value"]')?.textContent;
    }

    it('adds and removes values on click and keeps the popup open', async () => {
      const onValueChange = vi.fn();
      await renderMultiple({ defaultValue: ['apple'], onValueChange });

      await click(query.combobox());
      await click(query.text('Cherry'));
      expect(onValueChange).toHaveBeenLastCalledWith(['apple', 'cherry']);

      await click(query.text('Apple'));
      expect(onValueChange).toHaveBeenLastCalledWith(['cherry']);

      expect(query.combobox()).toHaveAttribute('data-open', '');
      const options = query.option.all();
      expect(options[0]).toHaveAttribute('aria-selected', 'false');
      expect(options[2]).toHaveAttribute('aria-selected', 'true');
    });

    it('toggles the active option with Enter and keeps the popup open', async () => {
      const onValueChange = vi.fn();
      await renderMultiple({ onValueChange });

      await click(query.combobox());
      await press.ArrowDown();
      await press.Enter();

      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.calls[0]?.[0]).toHaveLength(1);
      expect(query.combobox()).toHaveAttribute('data-open', '');

      await press.Escape();
      expect(query.combobox()).toHaveAttribute('data-closed', '');
    });

    it('marks every selected option and the listbox as multiselectable', async () => {
      await renderMultiple({ defaultValue: ['apple', 'cherry'], defaultOpen: true });

      const options = query.option.all();
      expect(options.map(option => option.getAttribute('aria-selected'))).toEqual(['true', 'false', 'true']);
      expect(query.listbox()).toHaveAttribute('aria-multiselectable', 'true');
    });

    it('shows the placeholder for an empty selection', async () => {
      await renderMultiple({ defaultValue: [] });
      expect(valueText()).toBe('Pick fruits...');
    });

    it('joins the selected labels in value order', async () => {
      await renderMultiple({ defaultValue: ['cherry', 'apple'] });
      expect(valueText()).toBe('Cherry, Apple');
    });

    it('passes the selected values to a Value render function', async () => {
      await renderMultiple({
        defaultValue: ['banana', 'cherry'],
        renderValue: value => `${value.length} selected`,
      });
      expect(valueText()).toBe('2 selected');
    });

    it('keeps the labels after the popup closes', async () => {
      await renderMultiple({});

      await click(query.combobox());
      await click(query.text('Banana'));
      await click(query.text('Apple'));
      await press.Escape();

      expect(valueText()).toBe('Banana, Apple');
    });

    it('keeps the displayed values when the controlled parent rejects the change', async () => {
      await renderMultiple({ value: ['apple'], onValueChange: () => {} });

      await click(query.combobox());
      await click(query.text('Banana'));

      expect(valueText()).toBe('Apple');
      expect(query.option.all()[1]).toHaveAttribute('aria-selected', 'false');
    });

    it('does not toggle a disabled option', async () => {
      const onValueChange = vi.fn();
      await renderMultiple({ onValueChange, disabledValue: 'banana' });

      await click(query.combobox());
      await click(query.text('Banana'));

      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('opens on the last selected value', async () => {
      await renderMultiple({ defaultValue: ['apple', 'cherry'] });

      const trigger = query.combobox();
      trigger.focus();
      await press.ArrowDown();

      const options = query.option.all();
      await waitFor(() => expect(document.activeElement).toBe(options[2]));
      expect(options[2]).toHaveAttribute('data-active', '');
    });

    it('reopens on the first option after the last value is removed', async () => {
      await renderMultiple({ defaultValue: ['cherry'] });

      const trigger = query.combobox();
      await click(trigger);
      await click(query.option('Cherry'));
      await press.Escape();
      await waitFor(() => expect(query.listbox.maybe()).toBeNull());

      trigger.focus();
      await press.ArrowDown();

      const options = query.option.all();
      await waitFor(() => expect(document.activeElement).toBe(options[0]));
    });
    describe('maxSelected', () => {
      it('disables unselected options once reached, and frees them when a value is removed', async () => {
        const onValueChange = vi.fn();
        await renderMultiple({ maxSelected: 2, onValueChange });

        await click(query.combobox());
        await click(query.option('Apple'));
        await click(query.option('Banana'));

        const cherry = query.option('Cherry');
        expect(cherry).toHaveAttribute('aria-disabled', 'true');
        expect(cherry).toHaveAttribute('data-disabled', '');
        expect(query.option('Apple')).not.toHaveAttribute('aria-disabled');

        await click(cherry);
        expect(onValueChange).toHaveBeenLastCalledWith(['apple', 'banana']);

        await click(query.option('Apple'));
        expect(onValueChange).toHaveBeenLastCalledWith(['banana']);
        expect(query.option('Cherry')).not.toHaveAttribute('aria-disabled');
      });

      it('reaches the disabled options with the arrow keys, and ignores Enter on them', async () => {
        const onValueChange = vi.fn();
        await renderMultiple({ maxSelected: 2, defaultValue: ['apple', 'banana'], onValueChange });

        await focus(query.combobox());
        await press.ArrowDown();
        await waitFor(() => expect(document.activeElement).toBe(query.option('Banana')));
        await press.ArrowDown();
        expect(document.activeElement).toBe(query.option('Cherry'));

        await press.Enter();
        expect(onValueChange).not.toHaveBeenCalled();
      });

      it('skips the disabled options when typing', async () => {
        await renderMultiple({ maxSelected: 2, defaultValue: ['apple', 'banana'] });

        await focus(query.combobox());
        await press.ArrowDown();
        await waitFor(() => expect(document.activeElement).toBe(query.option('Banana')));
        await press('c');

        expect(document.activeElement).toBe(query.option('Banana'));
      });

      it('keeps a value above the limit and disables the unselected options', async () => {
        await renderMultiple({ maxSelected: 1, defaultValue: ['apple', 'banana'], defaultOpen: true });

        expect(valueText()).toBe('Apple, Banana');
        expect(query.option('Cherry')).toHaveAttribute('aria-disabled', 'true');
        expect(query.option('Apple')).not.toHaveAttribute('aria-disabled');
      });
    });
  });

  describe('select all', () => {
    async function renderSelectAll(
      props: {
        value?: string[];
        defaultValue?: string[];
        onValueChange?: (value: string[]) => void;
        disabledValues?: string[];
        maxSelected?: number;
        selectAll?: React.ComponentProps<typeof Select.SelectAll>;
      } = {},
    ) {
      const { disabledValues = [], selectAll, ...rootProps } = props;
      return render(
        <Select.Root
          items={fruits}
          alignItemWithTrigger={false}
          {...rootProps}
          multiple
        >
          <Select.Trigger aria-label='Fruits'>
            <Select.Value placeholder='Pick fruits...' />
          </Select.Trigger>
          <Select.Positioner>
            <Select.Popup>
              <Select.SelectAll {...selectAll}>Select all</Select.SelectAll>
              <Select.Separator />
              {fruits.map(({ label, value }) => (
                <Select.Item
                  key={value}
                  value={value}
                  label={label}
                  disabled={disabledValues.includes(value)}
                >
                  {label}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );
    }

    function selectAllOption() {
      return query.option('Select all');
    }

    it('selects every option, keeping the popup open, then clears them on a second press', async () => {
      const onValueChange = vi.fn();
      await renderSelectAll({ onValueChange });

      await click(query.combobox());
      await click(selectAllOption());
      expect(onValueChange).toHaveBeenLastCalledWith(['apple', 'banana', 'cherry']);
      expect(selectAllOption()).toHaveAttribute('aria-selected', 'true');
      expect(selectAllOption()).toHaveAttribute('aria-checked', 'true');
      expect(selectAllOption()).toHaveAttribute('data-checked', '');
      expect(query.combobox()).toHaveAttribute('data-open', '');

      await click(selectAllOption());
      expect(onValueChange).toHaveBeenLastCalledWith([]);
      expect(selectAllOption()).toHaveAttribute('aria-selected', 'false');
      expect(selectAllOption()).toHaveAttribute('aria-checked', 'false');
      expect(selectAllOption()).not.toHaveAttribute('data-checked');
    });

    it('shows the mixed state while some options are selected, and selects the rest on press', async () => {
      const onValueChange = vi.fn();
      await renderSelectAll({ defaultValue: ['cherry'], onValueChange });

      await click(query.combobox());
      expect(selectAllOption()).toHaveAttribute('data-indeterminate', '');
      expect(selectAllOption()).toHaveAttribute('aria-selected', 'false');
      expect(selectAllOption()).toHaveAttribute('aria-checked', 'mixed');

      await click(selectAllOption());
      expect(onValueChange).toHaveBeenLastCalledWith(['cherry', 'apple', 'banana']);
      expect(selectAllOption()).not.toHaveAttribute('data-indeterminate');
    });

    it('leaves disabled options as they are', async () => {
      const onValueChange = vi.fn();
      await renderSelectAll({ defaultValue: ['banana'], disabledValues: ['banana', 'cherry'], onValueChange });

      await click(query.combobox());
      await click(selectAllOption());
      expect(onValueChange).toHaveBeenLastCalledWith(['banana', 'apple']);
      expect(selectAllOption()).toHaveAttribute('data-checked', '');

      await click(selectAllOption());
      expect(onValueChange).toHaveBeenLastCalledWith(['banana']);
    });

    it('is disabled when every option is disabled', async () => {
      const onValueChange = vi.fn();
      await renderSelectAll({ disabledValues: ['apple', 'banana', 'cherry'], onValueChange });

      await click(query.combobox());
      expect(selectAllOption()).toHaveAttribute('aria-disabled', 'true');
      expect(selectAllOption()).toHaveAttribute('data-disabled', '');

      await click(selectAllOption());
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('is disabled by its disabled prop, whatever element it renders', async () => {
      const onValueChange = vi.fn();
      await renderSelectAll({ selectAll: { disabled: true, render: <div /> }, onValueChange });

      await click(query.combobox());
      expect(selectAllOption()).toHaveAttribute('aria-disabled', 'true');
      expect(selectAllOption()).toHaveAttribute('data-disabled', '');

      await click(selectAllOption());
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('stays checked while disabled when every option is selected', async () => {
      await renderSelectAll({ selectAll: { disabled: true }, defaultValue: ['apple', 'banana', 'cherry'] });

      await click(query.combobox());
      expect(selectAllOption()).toHaveAttribute('aria-checked', 'true');
      expect(selectAllOption()).toHaveAttribute('data-checked', '');
      expect(selectAllOption()).not.toHaveAttribute('data-indeterminate');
    });

    it('keeps the label of a selected value whose option is not rendered', async () => {
      await render(
        <Select.Root
          items={[...fruits, { label: 'Durian', value: 'durian' }]}
          alignItemWithTrigger={false}
          defaultValue={['durian']}
          multiple
        >
          <Select.Trigger aria-label='Fruits'>
            <Select.Value data-testid='select-value' />
          </Select.Trigger>
          <Select.Positioner>
            <Select.Popup>
              <Select.SelectAll>Select all</Select.SelectAll>
              {fruits.map(({ label, value }) => (
                <Select.Item
                  key={value}
                  value={value}
                  label={label}
                >
                  {label}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );

      await click(query.combobox());
      await click(selectAllOption());

      expect(screen.getByTestId('select-value')).toHaveTextContent('Durian, Apple, Banana, Cherry');
    });

    it('is reached with the arrow keys and pressed with Enter', async () => {
      const onValueChange = vi.fn();
      await renderSelectAll({ onValueChange });

      await focus(query.combobox());
      await press.ArrowDown();
      await waitFor(() => expect(document.activeElement).toBe(selectAllOption()));
      await press.Enter();

      expect(onValueChange).toHaveBeenLastCalledWith(['apple', 'banana', 'cherry']);
    });

    it('hides the separator from assistive tech and skips it with the arrow keys', async () => {
      await renderSelectAll();

      await focus(query.combobox());
      await press.ArrowDown();
      await waitFor(() => expect(document.activeElement).toBe(selectAllOption()));
      await press.ArrowDown();

      expect(query.option('Apple')).toHaveFocus();
      expect(query.separator.maybe()).toBeNull();
    });

    it.each([
      ['Control', { ctrlKey: true }],
      ['Meta', { metaKey: true }],
    ] as const)('toggles every option with %s+A', async (_, modifiers) => {
      const onValueChange = vi.fn();
      await renderSelectAll({ onValueChange });

      await focus(query.combobox());
      await press.ArrowDown();
      await waitFor(() => expect(document.activeElement).toBe(selectAllOption()));

      await press('a', modifiers);
      expect(onValueChange).toHaveBeenLastCalledWith(['apple', 'banana', 'cherry']);

      await press('a', modifiers);
      expect(onValueChange).toHaveBeenLastCalledWith([]);
    });

    it('leaves the value alone on Control+A while the Select all row is disabled', async () => {
      const onValueChange = vi.fn();
      await renderSelectAll({ selectAll: { disabled: true }, onValueChange });

      await focus(query.combobox());
      await press.ArrowDown();
      await waitFor(() => expect(document.activeElement).toBe(selectAllOption()));
      await press('a', { ctrlKey: true });

      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('leaves the value alone on Control+A without a Select all row', async () => {
      const onValueChange = vi.fn();
      await render(
        <Select.Root
          items={fruits}
          alignItemWithTrigger={false}
          multiple
          onValueChange={onValueChange}
        >
          <Select.Trigger aria-label='Fruits'>
            <Select.Value />
          </Select.Trigger>
          <Select.Positioner>
            <Select.Popup>
              {fruits.map(({ label, value }) => (
                <Select.Item
                  key={value}
                  value={value}
                  label={label}
                >
                  {label}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );

      await focus(query.combobox());
      await press.ArrowDown();
      await waitFor(() => expect(document.activeElement).toBe(query.option('Apple')));
      await press('a', { ctrlKey: true });

      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('follows a controlled value', async () => {
      function Controlled() {
        const [value, setValue] = useState<string[]>(['apple']);
        return (
          <>
            <output data-testid='value'>{value.join(',')}</output>
            <Select.Root
              items={fruits}
              alignItemWithTrigger={false}
              multiple
              value={value}
              onValueChange={setValue}
            >
              <Select.Trigger>
                <Select.Value />
              </Select.Trigger>
              <Select.Positioner>
                <Select.Popup>
                  <Select.SelectAll>Select all</Select.SelectAll>
                  {fruits.map(({ label, value: optionValue }) => (
                    <Select.Item
                      key={optionValue}
                      value={optionValue}
                      label={label}
                    >
                      {label}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Root>
          </>
        );
      }
      await render(<Controlled />);

      await click(query.combobox());
      await click(selectAllOption());
      expect(screen.getByTestId('value')).toHaveTextContent('apple,banana,cherry');
      expect(query.combobox()).toHaveTextContent('Apple, Banana, Cherry');
    });

    describe('with maxSelected', () => {
      it('is disabled when selecting every enabled option would pass the limit', async () => {
        const onValueChange = vi.fn();
        await renderSelectAll({ maxSelected: 2, onValueChange });

        await click(query.combobox());
        expect(selectAllOption()).toHaveAttribute('aria-disabled', 'true');
        expect(selectAllOption()).toHaveAttribute('data-disabled', '');

        await click(selectAllOption());
        await press('a', { ctrlKey: true });
        expect(onValueChange).not.toHaveBeenCalled();
      });

      it('is enabled when every enabled option fits the limit', async () => {
        const onValueChange = vi.fn();
        await renderSelectAll({ maxSelected: 2, disabledValues: ['cherry'], onValueChange });

        await click(query.combobox());
        expect(selectAllOption()).not.toHaveAttribute('aria-disabled');

        await click(selectAllOption());
        expect(onValueChange).toHaveBeenLastCalledWith(['apple', 'banana']);
      });

      it('still clears every option when the value is above the limit', async () => {
        const onValueChange = vi.fn();
        await renderSelectAll({ maxSelected: 2, defaultValue: ['apple', 'banana', 'cherry'], onValueChange });

        await click(query.combobox());
        expect(selectAllOption()).not.toHaveAttribute('aria-disabled');

        await click(selectAllOption());
        expect(onValueChange).toHaveBeenLastCalledWith([]);
      });
    });

    it('has no axe violations in the mixed state', async () => {
      const { container } = await renderSelectAll({ defaultValue: ['apple'] });
      await click(query.combobox());
      await expectAccessible(container);
    });

    it('renders nothing without multiple', async () => {
      await render(
        <Select.Root
          items={fruits}
          defaultOpen
        >
          <Select.Positioner>
            <Select.Popup>
              <Select.SelectAll>Select all</Select.SelectAll>
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>,
      );
      expect(query.option.maybe('Select all')).toBeNull();
    });
  });

  it('forwards refs to the value and the options', async () => {
    const value = createRef<HTMLSpanElement>();
    const option = createRef<HTMLButtonElement>();
    await render(
      <Select.Root
        items={fruits}
        defaultOpen
        alignItemWithTrigger={false}
      >
        <Select.Trigger>
          <Select.Value
            ref={value}
            data-testid='select-value'
            placeholder='Pick a fruit...'
          />
        </Select.Trigger>
        <Select.Positioner>
          <Select.Popup>
            <Select.Item
              ref={option}
              value='apple'
              label='Apple'
            >
              Apple
            </Select.Item>
          </Select.Popup>
        </Select.Positioner>
      </Select.Root>,
    );
    expect(value.current).toBe(screen.getByTestId('select-value'));
    expect(option.current).toBe(query.option('Apple'));
  });
});

describe('Select.ItemIndicator', () => {
  async function renderIndicators(props: {
    keepMounted?: boolean;
    multiple?: boolean;
    defaultValue?: string | string[];
  }) {
    const { keepMounted, multiple, defaultValue } = props;
    const items = fruits.map(({ label, value }) => (
      <Select.Item
        key={value}
        value={value}
        label={label}
      >
        {label}
        <Select.ItemIndicator
          data-testid={`indicator-${value}`}
          keepMounted={keepMounted}
        />
      </Select.Item>
    ));
    const popup = (
      <Select.Positioner>
        <Select.Popup>{items}</Select.Popup>
      </Select.Positioner>
    );
    if (multiple) {
      return render(
        <Select.Root
          multiple
          items={fruits}
          alignItemWithTrigger={false}
          defaultOpen
          defaultValue={Array.isArray(defaultValue) ? defaultValue : []}
        >
          <Select.Trigger>
            <Select.Value placeholder='Pick fruits...' />
          </Select.Trigger>
          {popup}
        </Select.Root>,
      );
    }
    return render(
      <Select.Root
        items={fruits}
        alignItemWithTrigger={false}
        defaultOpen
        defaultValue={typeof defaultValue === 'string' ? defaultValue : null}
      >
        <Select.Trigger>
          <Select.Value placeholder='Pick a fruit...' />
        </Select.Trigger>
        {popup}
      </Select.Root>,
    );
  }

  it('renders only inside the selected item, hidden from assistive technology', async () => {
    await renderIndicators({ defaultValue: 'banana' });

    expect(screen.queryByTestId('indicator-apple')).not.toBeInTheDocument();
    expect(screen.getByTestId('indicator-banana')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByTestId('indicator-cherry')).not.toBeInTheDocument();
  });

  it('renders in every item with keepMounted, marking only the selected one', async () => {
    await renderIndicators({ keepMounted: true, defaultValue: 'banana' });

    expect(screen.getByTestId('indicator-apple')).not.toHaveAttribute('data-selected');
    expect(screen.getByTestId('indicator-apple')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('indicator-banana')).toHaveAttribute('data-selected', '');
    expect(screen.getByTestId('indicator-cherry')).not.toHaveAttribute('data-selected');
  });

  it('follows the selection as items are toggled with multiple', async () => {
    await renderIndicators({ multiple: true, defaultValue: ['apple'] });

    await click(query.option('Banana'));
    expect(screen.getByTestId('indicator-apple')).toBeInTheDocument();
    expect(screen.getByTestId('indicator-banana')).toBeInTheDocument();

    await click(query.option('Apple'));
    expect(screen.queryByTestId('indicator-apple')).not.toBeInTheDocument();
    expect(screen.getByTestId('indicator-banana')).toBeInTheDocument();
  });

  it('requires an item around it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<Select.ItemIndicator />)).rejects.toThrow('Must be rendered inside <Select.Item>.');
  });
});

describe('Select.Group', () => {
  async function renderGrouped(props: { defaultOpen?: boolean; defaultValue?: string } = { defaultOpen: true }) {
    return render(
      <Select.Root
        items={fruits}
        alignItemWithTrigger={false}
        {...props}
      >
        <Select.Trigger aria-label='Fruit'>
          <Select.Value placeholder='Pick a fruit...' />
        </Select.Trigger>
        <Select.Positioner>
          <Select.Popup>
            <Select.Group>
              <Select.GroupLabel>Pome</Select.GroupLabel>
              <Select.Item
                value='apple'
                label='Apple'
              >
                Apple
              </Select.Item>
            </Select.Group>
            <Select.Group>
              <Select.GroupLabel>Other</Select.GroupLabel>
              <Select.Item
                value='banana'
                label='Banana'
              >
                Banana
              </Select.Item>
              <Select.Item
                value='cherry'
                label='Cherry'
              >
                Cherry
              </Select.Item>
            </Select.Group>
          </Select.Popup>
        </Select.Positioner>
      </Select.Root>,
    );
  }

  it('names each group by its label', async () => {
    await renderGrouped();
    const pome = query.group('Pome');
    const other = query.group('Other');
    expect(pome).toContainElement(query.option('Apple'));
    expect(other).toContainElement(query.option('Cherry'));
  });

  it('moves the active option across groups with the arrow keys', async () => {
    await renderGrouped({ defaultValue: 'apple' });
    await focus(query.combobox());
    await press.ArrowDown();
    await waitFor(() => expect(query.option('Apple')).toHaveFocus());

    await press.ArrowDown();

    expect(query.option('Banana')).toHaveFocus();
  });

  it('has no violations when open', async () => {
    await renderGrouped();
    await expectAccessible(document.body);
  });

  it('forwards refs to the group and its label', async () => {
    const groupRef = createRef<HTMLDivElement>();
    const labelRef = createRef<HTMLDivElement>();
    await render(
      <Select.Group ref={groupRef}>
        <Select.GroupLabel ref={labelRef}>Pome</Select.GroupLabel>
      </Select.Group>,
    );

    expect(groupRef.current).toBe(query.group('Pome'));
    expect(labelRef.current).toHaveTextContent('Pome');
  });

  it('throws when the label is used outside <Select.Group>', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<Select.GroupLabel>Fruits</Select.GroupLabel>)).rejects.toThrow(
      'Must be rendered inside <Select.Group>.',
    );
  });
});

describe('Select item renders', () => {
  it('re-renders only the options whose highlight changes in a multiple select', async () => {
    const renders: string[] = [];
    const options = [...fruits, { label: 'Date', value: 'date' }];
    await render(
      <Select.Root
        items={options}
        alignItemWithTrigger={false}
        multiple
        defaultValue={['banana']}
      >
        <Select.Trigger>
          <Select.Value placeholder='Pick a fruit...' />
        </Select.Trigger>
        <Select.Positioner>
          <Select.Popup>
            {options.map(({ label, value }) => (
              <Select.Item
                key={value}
                value={value}
                label={label}
                render={props => {
                  renders.push(value);
                  return (
                    <button
                      type='button'
                      {...props}
                    />
                  );
                }}
              >
                {label}
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Root>,
    );
    await click(query.combobox());
    await waitFor(() => expect(query.option('Banana')).toHaveAttribute('data-active'));

    renders.length = 0;
    await press.ArrowDown();
    expect(query.option('Cherry')).toHaveAttribute('data-active');
    expect(new Set(renders)).toEqual(new Set(['banana', 'cherry']));

    await press.Enter();
    expect(query.option('Cherry')).toHaveAttribute('aria-selected', 'true');
    expect(query.option('Banana')).toHaveAttribute('aria-selected', 'true');
  });

  it('re-renders only the options whose highlight changes in a controlled single select', async () => {
    const renders: string[] = [];
    await render(
      <Select.Root
        items={fruits}
        alignItemWithTrigger={false}
        value='banana'
        onValueChange={() => {}}
      >
        <Select.Trigger>
          <Select.Value placeholder='Pick a fruit...' />
        </Select.Trigger>
        <Select.Positioner>
          <Select.Popup>
            {fruits.map(({ label, value }) => (
              <Select.Item
                key={value}
                value={value}
                label={label}
                render={props => {
                  renders.push(value);
                  return (
                    <button
                      type='button'
                      {...props}
                    />
                  );
                }}
              >
                {label}
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Root>,
    );
    await click(query.combobox());
    await waitFor(() => expect(query.option('Banana')).toHaveAttribute('data-active'));

    renders.length = 0;
    await press.ArrowDown();
    expect(query.option('Cherry')).toHaveAttribute('data-active');
    expect(new Set(renders)).toEqual(new Set(['banana', 'cherry']));
  });
});

describe('Select selection in a transition', () => {
  const neverResolves = new Promise<never>(() => {});
  function Suspends(): never {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- Suspending is React's thrown-thenable protocol; `React.use()` needs React 19.
    throw neverResolves;
  }

  type HoverRender = { item: string; hovered: string | null; active: boolean };
  type ItemRender = { item: string; parentValue: string; selected: unknown };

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
    const [value, setValue] = useState<string>('');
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
          <Select.Root
            open
            items={fruits}
            alignItemWithTrigger={false}
            value={parentValue}
            onValueChange={next => (update === 'deferred' ? setValue(next) : startTransition(() => setValue(next)))}
          >
            <Select.Trigger>
              <Select.Value placeholder='Pick a fruit...' />
            </Select.Trigger>
            <Select.Positioner>
              <Select.Popup>
                {fruits.map(fruit => (
                  <Select.Item
                    key={fruit.value}
                    value={fruit.value}
                    label={fruit.label}
                    render={props => {
                      onRenderItem?.({ item: fruit.value, parentValue, selected: props['aria-selected'] });
                      const active = 'data-active' in props;
                      onRenderHover?.({ item: fruit.value, hovered, active });
                      return (
                        <button
                          type='button'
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
                        </button>
                      );
                    }}
                  >
                    {fruit.label}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Root>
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

      await click(await query.option.wait('Banana'));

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

      await click(await query.option.wait('Banana'));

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

      await click(await query.option.wait('Banana'));

      await waitFor(() => expect(query.text('Pending')).toBeInTheDocument());
      expect(query.text.maybe('Loading')).toBeNull();
      expect(query.option('Banana')).toHaveAttribute('aria-selected', 'false');
    });
  });

  it('moves the highlight with arrow keys while an unrelated transition is pending', async () => {
    await render(<Fixture />);

    await click(query.button('Load more'));
    await waitFor(() => expect(query.text('Loading more')).toBeInTheDocument());

    await focus(query.option('Apple'));
    await press.ArrowDown();

    expect(query.option('Banana')).toHaveAttribute('data-active');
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
