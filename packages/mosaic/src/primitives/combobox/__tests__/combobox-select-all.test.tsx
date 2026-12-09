import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { axe } from '../../test-utils/axe';
import { Combobox } from '../index';

afterEach(() => cleanup());

const fruits = [
  { value: 'apple', label: 'Apple' },
  { value: 'banana', label: 'Banana' },
  { value: 'blueberry', label: 'Blueberry' },
  { value: 'cherry', label: 'Cherry', disabled: true },
];

type Fruit = (typeof fruits)[number];

function Harness({
  defaultValue = [],
  maxSelected,
  disabled,
  multiple = true,
  onValueChange,
  onOpenChange,
}: {
  defaultValue?: string[];
  maxSelected?: number;
  disabled?: boolean;
  multiple?: boolean;
  onValueChange?: (value: string[]) => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const popup = (
    <Combobox.Portal>
      <Combobox.Positioner>
        <Combobox.Popup>
          <Combobox.SelectAll>Select all</Combobox.SelectAll>
          <Combobox.Collection>
            {(fruit: Fruit) => (
              <Combobox.Item
                key={fruit.value}
                value={fruit.value}
                label={fruit.label}
                disabled={fruit.disabled}
              >
                {fruit.label}
              </Combobox.Item>
            )}
          </Combobox.Collection>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
  const input = <Combobox.Input aria-label='Fruit' />;
  if (!multiple) {
    return (
      <Combobox.Root
        items={fruits}
        itemToStringLabel={fruit => fruit.label}
        openOnInputClick
      >
        {input}
        {popup}
      </Combobox.Root>
    );
  }
  return (
    <Combobox.Root
      multiple
      items={fruits}
      itemToStringLabel={fruit => fruit.label}
      defaultValue={defaultValue}
      maxSelected={maxSelected}
      disabled={disabled}
      onValueChange={onValueChange}
      onOpenChange={onOpenChange}
      openOnInputClick
    >
      {input}
      {popup}
    </Combobox.Root>
  );
}

function selectAll() {
  return screen.getByRole('option', { name: 'Select all' });
}

describe('Combobox.SelectAll', () => {
  it('selects every enabled item, then clears them', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));
    await user.click(selectAll());

    expect(onValueChange).toHaveBeenLastCalledWith(['apple', 'banana', 'blueberry']);
    expect(screen.getByRole('combobox', { name: 'Fruit' })).toHaveFocus();
    expect(selectAll()).toHaveAttribute('aria-checked', 'true');
    expect(selectAll()).toHaveAttribute('data-checked');

    await user.click(selectAll());

    expect(onValueChange).toHaveBeenLastCalledWith([]);
    expect(selectAll()).toHaveAttribute('aria-checked', 'false');
  });

  it('is mixed while only some items are selected', async () => {
    const user = userEvent.setup();
    render(<Harness defaultValue={['apple']} />);

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));

    expect(selectAll()).toHaveAttribute('aria-checked', 'mixed');
    expect(selectAll()).toHaveAttribute('data-indeterminate');
  });

  it('keeps a disabled item as it is', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Harness
        defaultValue={['cherry', 'apple', 'banana', 'blueberry']}
        onValueChange={onValueChange}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));
    expect(selectAll()).toHaveAttribute('aria-checked', 'true');
    await user.click(selectAll());

    expect(onValueChange).toHaveBeenLastCalledWith(['cherry']);
  });

  it('covers only the items that match the search, and keeps the search and popup', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Harness
        defaultValue={['apple']}
        onValueChange={onValueChange}
      />,
    );
    const input = screen.getByRole('combobox', { name: 'Fruit' });

    await user.click(input);
    await user.type(input, 'b');
    expect(selectAll()).toHaveAttribute('aria-checked', 'false');
    await user.click(selectAll());

    expect(onValueChange).toHaveBeenLastCalledWith(['apple', 'banana', 'blueberry']);
    expect(input).toHaveValue('b');
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.click(selectAll());

    expect(onValueChange).toHaveBeenLastCalledWith(['apple']);
  });

  it('highlights the first matching item, not itself, while typing', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });

    await user.click(input);
    await user.type(input, 'b');

    expect(screen.getByRole('option', { name: 'Banana' })).toHaveAttribute('data-active');
    expect(selectAll()).not.toHaveAttribute('data-active');
  });

  it('is reached first with the arrow keys and toggled with Enter', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));
    await user.keyboard('{ArrowDown}');

    expect(selectAll()).toHaveAttribute('data-active');

    await user.keyboard('{Enter}');

    expect(onValueChange).toHaveBeenLastCalledWith(['apple', 'banana', 'blueberry']);
  });

  it('is disabled when selecting every item would pass maxSelected', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Harness
        maxSelected={2}
        onValueChange={onValueChange}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));

    expect(selectAll()).toHaveAttribute('aria-disabled', 'true');
    expect(selectAll()).toHaveAttribute('data-disabled');

    await user.click(selectAll());
    await user.keyboard('{ArrowDown}{Enter}');

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('still clears every item when maxSelected is reached', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Harness
        maxSelected={3}
        defaultValue={['apple', 'banana', 'blueberry']}
        onValueChange={onValueChange}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));
    await user.click(selectAll());

    expect(onValueChange).toHaveBeenLastCalledWith([]);
  });

  it('is disabled when no item matches the search', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });

    await user.click(input);
    await user.type(input, 'zzz');

    expect(selectAll()).toHaveAttribute('aria-disabled', 'true');
  });

  it('renders nothing unless the Combobox is multiple', async () => {
    const user = userEvent.setup();
    render(<Harness multiple={false} />);

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));

    expect(screen.getByRole('option', { name: 'Apple' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Select all' })).not.toBeInTheDocument();
  });

  it('has no axe violations', async () => {
    const user = userEvent.setup();
    render(<Harness defaultValue={['apple']} />);

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));

    expect(await axe(screen.getByRole('listbox'))).toHaveNoViolations();
  });
});
