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
}: {
  initial?: FilterCondition[];
  onValueChange?: (value: FilterCondition[]) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <MosaicProvider>
      <Filter.Root
        fields={fields}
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
});
