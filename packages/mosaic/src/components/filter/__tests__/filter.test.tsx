import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { MosaicProvider } from '../../../mosaic-provider';
import type { FilterCondition, FilterField } from '../index';
import { Filter } from '../index';

const fields: FilterField[] = [
  {
    id: 'role',
    label: 'Role',
    type: 'option',
    options: [
      { value: 'admin', label: 'Admin' },
      { value: 'member', label: 'Member' },
      { value: 'guest', label: 'Guest' },
    ],
  },
  { id: 'name', label: 'Name', type: 'text' },
  { id: 'seats', label: 'Seats', type: 'number' },
];

function Harness({
  initial = [],
  onValueChange,
  fields: fieldList = fields,
  disabled,
}: {
  initial?: FilterCondition[];
  onValueChange?: (value: FilterCondition[]) => void;
  fields?: FilterField[];
  disabled?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <MosaicProvider>
      <Filter.Root
        fields={fieldList}
        disabled={disabled}
        value={value}
        onValueChange={next => {
          setValue(next);
          onValueChange?.(next);
        }}
      >
        <Filter.Add />
        <Filter.Bar />
      </Filter.Root>
      <output data-testid='value'>
        {JSON.stringify(value.map(({ field, operator, value: v }) => [field, operator, v]))}
      </output>
    </MosaicProvider>
  );
}

async function openField(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: 'Add filter' }));
  const item = await screen.findByRole('menuitem', { name });
  for (let step = 0; step < fields.length && document.activeElement !== item; step++) {
    await user.keyboard('{ArrowDown}');
  }
  expect(item).toHaveFocus();
}

const applied = () => JSON.parse(screen.getByTestId('value').textContent ?? '[]');

describe('Mosaic Filter', () => {
  it('adds an option filter from the field submenu and names the chip by its summary', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await openField(user, 'Role');
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(screen.getByRole('menuitemcheckbox', { name: 'Admin' })).toHaveFocus());
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    await user.keyboard(' ');

    expect(applied()).toEqual([['role', 'isAnyOf', ['admin', 'member']]]);
    expect(screen.getByRole('group', { name: 'Role is any of Admin, Member' })).toBeInTheDocument();
  });

  it('switches the operator from the chip', async () => {
    const user = userEvent.setup();
    render(<Harness initial={[{ id: 'a', field: 'role', operator: 'is', value: ['admin'] }]} />);

    await user.click(screen.getByRole('button', { name: 'Role operator: is' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'is not' }));

    expect(applied()).toEqual([['role', 'isNot', ['admin']]]);
  });

  it('leads each option with a checkbox and each operator with a radio', async () => {
    const user = userEvent.setup();
    render(<Harness initial={[{ id: 'a', field: 'role', operator: 'is', value: ['admin'] }]} />);

    await user.click(screen.getByRole('button', { name: 'Role value: Admin' }));
    const admin = await screen.findByRole('menuitemcheckbox', { name: 'Admin' });
    expect(admin.firstElementChild?.querySelector('.cl-checkbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Role operator: is' }));
    const is = await screen.findByRole('menuitemradio', { name: 'is' });
    expect(is.firstElementChild?.querySelector('.cl-radio')).toBeInTheDocument();
  });

  it('opens a draft text filter and applies it on submit', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);

    await openField(user, 'Name');
    await user.keyboard('{Enter}');
    const input = await screen.findByRole('textbox', { name: 'Name' });
    expect(onValueChange).not.toHaveBeenCalled();

    await user.type(input, 'ada');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    expect(applied()).toEqual([['name', 'contains', 'ada']]);
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument());
  });

  it('drops a draft that is closed without a value', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await openField(user, 'Seats');
    await user.keyboard('{Enter}');
    await screen.findByRole('spinbutton', { name: 'Seats' });
    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('group', { name: 'Applied filters' })).not.toBeInTheDocument());
    expect(applied()).toEqual([]);
  });

  it('removes a chip and moves focus to the next one', async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initial={[
          { id: 'a', field: 'role', operator: 'is', value: ['admin'] },
          { id: 'b', field: 'name', operator: 'contains', value: 'ada' },
        ]}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Remove Role filter' }));

    expect(applied()).toEqual([['name', 'contains', 'ada']]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove Name filter' })).toHaveFocus());
  });

  it('removes a chip with Backspace on one of its buttons', async () => {
    const user = userEvent.setup();
    render(<Harness initial={[{ id: 'a', field: 'name', operator: 'contains', value: 'ada' }]} />);

    const chip = screen.getByRole('group', { name: 'Name contains ada' });
    within(chip).getByRole('button', { name: 'Remove Name filter' }).focus();
    await user.keyboard('{Backspace}');

    expect(applied()).toEqual([]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add filter' })).toHaveFocus());
  });

  it('clears every filter and returns focus to Add', async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initial={[
          { id: 'a', field: 'role', operator: 'is', value: ['admin'] },
          { id: 'b', field: 'seats', operator: 'between', value: [1, 5] },
        ]}
      />,
    );

    expect(screen.getByRole('group', { name: 'Seats is between 1 – 5' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(applied()).toEqual([]);
    expect(screen.getByText('Filters cleared')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add filter' })).toHaveFocus());
  });

  it('opens the existing chip instead of adding a second filter on the same field', async () => {
    const user = userEvent.setup();
    render(<Harness initial={[{ id: 'a', field: 'name', operator: 'contains', value: 'ada' }]} />);

    await openField(user, 'Name');
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveValue('ada');
    expect(screen.getAllByRole('button', { name: /^Remove/ })).toHaveLength(1);
  });

  it('discards an edit to an applied value on Escape and returns focus to the chip', async () => {
    const user = userEvent.setup();
    render(<Harness initial={[{ id: 'n', field: 'name', operator: 'contains', value: 'ada' }]} />);

    await user.click(screen.getByRole('button', { name: 'Name value: ada' }));
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'm');
    await user.keyboard('{Escape}');

    expect(applied()).toEqual([['name', 'contains', 'ada']]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Name value: ada' })).toHaveFocus());
  });

  it('removes a new draft on Escape', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await openField(user, 'Name');
    await user.keyboard('{Enter}');
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'ada');
    await user.keyboard('{Escape}');

    expect(applied()).toEqual([]);
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Name value/ })).not.toBeInTheDocument());
  });

  it('stops applying an option filter as soon as its last option is unchecked', async () => {
    const user = userEvent.setup();
    render(<Harness initial={[{ id: 'r', field: 'role', operator: 'is', value: ['admin'] }]} />);

    await user.click(screen.getByRole('button', { name: 'Role value: Admin' }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Admin' }));

    expect(applied()).toEqual([]);
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Member' }));
    expect(applied()).toEqual([['role', 'is', ['member']]]);
  });

  it('does not apply an edit once the filter is disabled', async () => {
    const user = userEvent.setup();
    const initial = [{ id: 'n', field: 'name', operator: 'contains' as const, value: 'ada' }];
    const { rerender } = render(<Harness initial={initial} />);

    await user.click(screen.getByRole('button', { name: 'Name value: ada' }));
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'm');
    rerender(
      <Harness
        initial={initial}
        disabled
      />,
    );
    await user.click(document.body);

    expect(applied()).toEqual([['name', 'contains', 'ada']]);
  });

  it('keeps the editor open and explains a value outside the field bounds', async () => {
    const user = userEvent.setup();
    render(<Harness fields={[{ id: 'seats', label: 'Seats', type: 'number', min: 1, max: 5 }]} />);

    await openField(user, 'Seats');
    await user.keyboard('{Enter}');
    const input = await screen.findByRole('spinbutton', { name: 'Seats' });
    await user.type(input, '9');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    expect(applied()).toEqual([]);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter 5 or less');
    expect(input).toHaveFocus();

    await user.clear(input);
    await user.type(input, '4');
    expect(input).not.toHaveAttribute('aria-invalid');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(applied()).toEqual([['seats', 'is', [4]]]);
  });
});
