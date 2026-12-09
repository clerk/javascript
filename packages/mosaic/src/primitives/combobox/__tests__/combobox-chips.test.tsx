import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { axe } from '../../test-utils/axe';
import { Combobox } from '../index';

afterEach(() => cleanup());

const fruits = [
  { value: 'apple', label: 'Apple' },
  { value: 'banana', label: 'Banana' },
  { value: 'cherry', label: 'Cherry' },
];

const labelOf = (value: string) => fruits.find(fruit => fruit.value === value)?.label ?? value;

interface HarnessProps {
  defaultValue?: string[];
  value?: string[];
  onValueChange?: (value: string[]) => void;
  onOpenChange?: (open: boolean) => void;
  maxSelected?: number;
  disabled?: boolean;
}

function Harness(props: HarnessProps) {
  return (
    <Combobox.Root
      multiple
      items={fruits}
      itemToStringLabel={fruit => fruit.label}
      openOnInputClick
      {...props}
    >
      <Combobox.Chips aria-label='Selected fruits'>
        <Combobox.Value>
          {(values: string[]) =>
            values.map(value => (
              <Combobox.Chip
                key={value}
                value={value}
              >
                {labelOf(value)}
                <Combobox.ChipRemove aria-label={`Remove ${labelOf(value)}`} />
              </Combobox.Chip>
            ))
          }
        </Combobox.Value>
        <Combobox.Input aria-label='Fruit' />
      </Combobox.Chips>
      <Combobox.Portal>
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
      </Combobox.Portal>
    </Combobox.Root>
  );
}

const input = () => screen.getByRole('combobox', { name: 'Fruit' });
const chip = (label: string) => screen.getByText(label, { selector: '[data-value]' });
const chipValues = () => Array.from(document.querySelectorAll('[data-value]')).map(el => el.getAttribute('data-value'));

describe('Combobox multiple', () => {
  it('toggles items in and out of the selection and keeps the popup open', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);

    await user.click(input());
    await user.click(screen.getByRole('option', { name: 'Apple' }));
    await user.click(screen.getByRole('option', { name: 'Cherry' }));

    expect(onValueChange).toHaveBeenLastCalledWith(['apple', 'cherry']);
    expect(screen.getByRole('option', { name: 'Apple' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('listbox')).toHaveAttribute('aria-multiselectable', 'true');
    expect(chipValues()).toEqual(['apple', 'cherry']);
    expect(input()).toHaveFocus();
    expect(input()).toHaveValue('');

    await user.click(screen.getByRole('option', { name: 'Apple' }));

    expect(onValueChange).toHaveBeenLastCalledWith(['cherry']);
    expect(screen.getByRole('option', { name: 'Apple' })).toHaveAttribute('aria-selected', 'false');
  });

  it('selects the highlighted item with Enter', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(input());
    await user.keyboard('{ArrowDown}{Enter}');

    expect(chipValues()).toEqual(['apple']);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('clears the search and closes the popup after picking a filtered item', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Harness onOpenChange={onOpenChange} />);

    await user.click(input());
    await user.type(input(), 'ban');
    await user.keyboard('{Enter}');

    expect(chipValues()).toEqual(['banana']);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(input()).toHaveValue('');
  });

  it('keeps the selection when the search text is cleared', async () => {
    const user = userEvent.setup();
    render(<Harness defaultValue={['apple']} />);

    await user.type(input(), 'c');
    await user.clear(input());

    expect(chipValues()).toEqual(['apple']);
  });

  it('removes the last chip on Backspace in an empty input', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Harness
        defaultValue={['apple', 'banana']}
        onValueChange={onValueChange}
      />,
    );

    input().focus();
    await user.keyboard('{Backspace}');

    expect(onValueChange).toHaveBeenLastCalledWith(['apple']);
    expect(input()).toHaveFocus();
  });

  it('moves between the input and chips with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<Harness defaultValue={['apple', 'banana']} />);

    input().focus();
    await user.keyboard('{ArrowLeft}');
    expect(chip('Banana')).toHaveFocus();

    await user.keyboard('{ArrowLeft}');
    expect(chip('Apple')).toHaveFocus();

    await user.keyboard('{ArrowLeft}');
    expect(input()).toHaveFocus();

    await user.keyboard('{ArrowLeft}{ArrowRight}');
    expect(input()).toHaveFocus();

    await user.keyboard('{ArrowLeft}');
    expect(chip('Banana')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(input()).toHaveFocus();
  });

  it('removes a focused chip with Backspace and focuses the chip that takes its place', async () => {
    const user = userEvent.setup();
    render(<Harness defaultValue={['apple', 'banana', 'cherry']} />);

    chip('Banana').focus();
    await user.keyboard('{Backspace}');
    expect(chipValues()).toEqual(['apple', 'cherry']);
    expect(chip('Cherry')).toHaveFocus();

    await user.keyboard('{Delete}');
    expect(chip('Apple')).toHaveFocus();

    await user.keyboard('{Delete}');
    expect(chipValues()).toEqual([]);
    expect(input()).toHaveFocus();
  });

  it('closes the popup when a chip gets focus and opens it on a vertical arrow from a chip', async () => {
    const user = userEvent.setup();
    render(<Harness defaultValue={['apple']} />);

    await user.click(input());
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.keyboard('{ArrowLeft}');
    expect(chip('Apple')).toHaveFocus();
    expect(input()).toHaveAttribute('aria-expanded', 'false');

    await user.keyboard('{ArrowDown}');
    expect(input()).toHaveFocus();
    expect(input()).toHaveAttribute('aria-expanded', 'true');
  });

  it('removes a chip from its remove button and focuses the input', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Harness
        defaultValue={['apple', 'banana']}
        onValueChange={onValueChange}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Remove Apple' }));

    expect(onValueChange).toHaveBeenLastCalledWith(['banana']);
    expect(input()).toHaveFocus();
  });

  it('keeps focus in the input when the remove button is pressed', () => {
    render(<Harness defaultValue={['apple']} />);

    expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'Remove Apple' }))).toBe(false);
  });

  it('focuses the input and opens the popup when the empty chips area is pressed', async () => {
    const user = userEvent.setup();
    render(<Harness defaultValue={['apple']} />);

    await user.click(screen.getByRole('toolbar', { name: 'Selected fruits' }));

    expect(input()).toHaveFocus();
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('marks the chips area as a toolbar only while it holds chips', async () => {
    const user = userEvent.setup();
    render(<Harness defaultValue={['apple']} />);

    expect(screen.getByRole('toolbar', { name: 'Selected fruits' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove Apple' }));

    expect(screen.queryByRole('toolbar')).toBeNull();
    expect(screen.queryByLabelText('Selected fruits')).toBeNull();
  });

  it('clears every value on Escape while the popup is closed', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Harness
        defaultValue={['apple', 'banana']}
        onValueChange={onValueChange}
      />,
    );

    await user.click(input());
    await user.keyboard('{Escape}');
    expect(onValueChange).not.toHaveBeenCalled();

    await user.keyboard('{Escape}');
    expect(onValueChange).toHaveBeenLastCalledWith([]);
  });

  it('follows a controlled value', async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [value, setValue] = useState(['apple']);
      return (
        <>
          <Harness
            value={value}
            onValueChange={setValue}
          />
          <output>{value.join(',')}</output>
        </>
      );
    }
    render(<Controlled />);

    await user.click(input());
    await user.click(screen.getByRole('option', { name: 'Banana' }));

    expect(screen.getByRole('status')).toHaveTextContent('apple,banana');
    expect(chipValues()).toEqual(['apple', 'banana']);
  });

  it('disables unselected items once maxSelected is reached, and frees them when a value is removed', async () => {
    const user = userEvent.setup();
    render(<Harness maxSelected={2} />);

    await user.click(input());
    await user.click(screen.getByRole('option', { name: 'Apple' }));
    await user.click(screen.getByRole('option', { name: 'Banana' }));

    const cherry = screen.getByRole('option', { name: 'Cherry' });
    expect(cherry).toHaveAttribute('aria-disabled', 'true');
    expect(cherry).toHaveAttribute('data-disabled');
    expect(screen.getByRole('option', { name: 'Apple' })).not.toHaveAttribute('aria-disabled');

    await user.click(cherry);
    expect(chipValues()).toEqual(['apple', 'banana']);

    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');
    expect(chipValues()).toEqual(['apple', 'banana']);

    await user.click(screen.getByRole('option', { name: 'Apple' }));
    expect(chipValues()).toEqual(['banana']);
    expect(screen.getByRole('option', { name: 'Cherry' })).not.toHaveAttribute('aria-disabled');
  });

  it('keeps a controlled value past maxSelected and disables the unselected items', async () => {
    const user = userEvent.setup();
    render(
      <Harness
        maxSelected={1}
        defaultValue={['apple', 'banana']}
      />,
    );

    await user.click(input());

    expect(chipValues()).toEqual(['apple', 'banana']);
    expect(screen.getByRole('option', { name: 'Cherry' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('option', { name: 'Apple' })).not.toHaveAttribute('aria-disabled');
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<Harness defaultValue={['apple', 'banana']} />);

    expect(await axe(container)).toHaveNoViolations();
  });

  it('keeps an inline surface open when a chip takes focus', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Combobox.Root
        multiple
        inline
        open
        onOpenChange={onOpenChange}
        defaultValue={['apple']}
      >
        <Combobox.Chips aria-label='Selected fruits'>
          <Combobox.Value>
            {(values: string[]) =>
              values.map(value => (
                <Combobox.Chip
                  key={value}
                  value={value}
                >
                  {labelOf(value)}
                </Combobox.Chip>
              ))
            }
          </Combobox.Value>
          <Combobox.Input aria-label='Fruit' />
        </Combobox.Chips>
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
      </Combobox.Root>,
    );

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));
    await user.keyboard('{ArrowLeft}');

    expect(
      screen.getByRole('toolbar', { name: 'Selected fruits' }).querySelector('[data-value="apple"]'),
    ).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('blocks typing, opening and removing chips when disabled', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Harness
        disabled
        defaultValue={['apple', 'banana']}
        onValueChange={onValueChange}
      />,
    );

    expect(input()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove Apple' })).toBeDisabled();

    await user.click(screen.getByRole('toolbar', { name: 'Selected fruits' }));
    chip('Banana').focus();
    await user.keyboard('{Delete}');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onValueChange).not.toHaveBeenCalled();
    expect(chipValues()).toEqual(['apple', 'banana']);
  });
});
