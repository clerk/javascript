import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ChevronDown } from '../../icons/glyphs/chevron-down';
import { MagnifyingGlass } from '../../icons/glyphs/magnifying-glass';
import { Button } from '../button';
import { Field } from '../field';
import { Icon } from '../icon';
import { InputContext } from '../input';
import { InputGroup } from '../input-group';
import { Combobox } from '.';

function FloatingCombobox(props?: { onValueChange?: (value: string | null) => void; anchor?: HTMLElement }) {
  return (
    <Combobox.Root onValueChange={props?.onValueChange}>
      <Combobox.InputGroup data-testid='fruit-group'>
        <Combobox.Input
          aria-label='Fruit'
          placeholder='Search fruit'
        />
        <InputGroup.End>
          <Combobox.Trigger
            aria-label='Toggle fruit options'
            render={<Button />}
          >
            <Icon
              glyph={ChevronDown}
              size='sm'
            />
          </Combobox.Trigger>
        </InputGroup.End>
      </Combobox.InputGroup>
      <Combobox.Popup anchor={props?.anchor}>
        <Combobox.Item
          value='apple'
          label='Apple'
        >
          Apple
          <Combobox.ItemIndicator data-testid='apple-check' />
        </Combobox.Item>
        <Combobox.Item
          value='banana'
          label='Banana'
        >
          Banana
          <Combobox.ItemIndicator data-testid='banana-check' />
        </Combobox.Item>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

describe('Mosaic Combobox', () => {
  it('reads defaults from InputContext, with own props winning', () => {
    render(
      <InputContext.Provider value={{ size: 'lg', variant: 'ghost' }}>
        <Combobox.Root>
          <Combobox.Input aria-label='Fruit' />
        </Combobox.Root>
        <Combobox.Root>
          <Combobox.Input
            aria-label='Vegetable'
            size='sm'
          />
        </Combobox.Root>
      </InputContext.Provider>,
    );
    const fruit = screen.getByRole('combobox', { name: 'Fruit' });
    expect(fruit).toHaveAttribute('data-size', 'lg');
    expect(fruit).toHaveAttribute('data-variant', 'ghost');
    expect(screen.getByRole('combobox', { name: 'Vegetable' })).toHaveAttribute('data-size', 'sm');
  });

  it('lets its input set its own size in a group', () => {
    render(
      <Combobox.Root>
        <Combobox.InputGroup size='sm'>
          <Combobox.Input
            aria-label='Fruit'
            size='lg'
          />
        </Combobox.InputGroup>
      </Combobox.Root>,
    );
    expect(screen.getByRole('combobox', { name: 'Fruit' })).toHaveAttribute('data-size', 'lg');
  });

  it.each([undefined, 'ghost', 'default'] as const)('supports the %s variant outside a group', variant => {
    render(
      <Combobox.Root>
        <Combobox.Input
          aria-label='Fruit'
          variant={variant}
        />
      </Combobox.Root>,
    );
    expect(screen.getByRole('combobox')).toHaveAttribute('data-variant', variant ?? 'default');
  });

  it('respects an explicit default variant inside a group', () => {
    render(
      <Combobox.Root>
        <InputGroup.Root>
          <Combobox.Input
            aria-label='Fruit'
            variant='default'
          />
        </InputGroup.Root>
      </Combobox.Root>,
    );
    expect(screen.getByRole('combobox')).toHaveAttribute('data-variant', 'default');
  });

  it('removes the check and selection when the input is cleared', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<FloatingCombobox onValueChange={onValueChange} />);
    await user.click(screen.getByRole('button', { name: 'Toggle fruit options' }));
    await user.click(screen.getByRole('option', { name: 'Apple' }));
    await user.clear(screen.getByRole('combobox'));
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    expect(screen.getByTestId('apple-check')).not.toHaveAttribute('data-selected');
    expect(screen.getByRole('option', { name: 'Apple' })).toHaveAttribute('aria-selected', 'false');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('combobox')).toHaveValue('');
  });
  it('keeps the check on the selection while another option is highlighted', async () => {
    const user = userEvent.setup();
    render(<FloatingCombobox />);
    const trigger = screen.getByRole('button', { name: 'Toggle fruit options' });
    await user.click(trigger);
    expect(screen.getByTestId('apple-check')).not.toHaveAttribute('data-selected');
    await user.click(screen.getByRole('option', { name: 'Apple' }));
    await user.click(trigger);
    await user.hover(screen.getByRole('option', { name: 'Banana' }));
    expect(screen.getByTestId('apple-check')).toBeVisible();
    expect(screen.getByTestId('apple-check')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('apple-check')).toHaveAttribute('data-selected', '');
    expect(screen.getByTestId('banana-check')).not.toHaveAttribute('data-selected');
    expect(screen.getByRole('option', { name: 'Apple' })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('option', { name: 'Banana' }));
    await user.click(trigger);
    expect(screen.getByTestId('banana-check')).toHaveAttribute('data-selected', '');
    expect(screen.getByTestId('apple-check')).not.toHaveAttribute('data-selected');
  });
  it('positions the popup against the full input group', async () => {
    const user = userEvent.setup();
    render(<FloatingCombobox />);
    const measureGroup = vi.spyOn(screen.getByTestId('fruit-group'), 'getBoundingClientRect');

    await user.click(screen.getByRole('button', { name: 'Toggle fruit options' }));

    await waitFor(() => expect(measureGroup).toHaveBeenCalled());
    expect(screen.getByRole('combobox', { name: 'Fruit' })).toHaveFocus();
  });

  it('stays open when the input group padding is pressed', async () => {
    const user = userEvent.setup();
    render(<FloatingCombobox />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    await user.click(screen.getByRole('button', { name: 'Toggle fruit options' }));

    await user.click(screen.getByTestId('fruit-group'));

    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveFocus();
  });

  it('opens its options from a composed trigger', async () => {
    const user = userEvent.setup();
    render(<FloatingCombobox />);

    const input = screen.getByRole('combobox', { name: 'Fruit' });
    const trigger = screen.getByRole('button', { name: 'Toggle fruit options' });
    expect(trigger).toHaveClass('cl-button', 'cl-combobox-trigger');
    expect(trigger).toHaveAttribute('data-size', 'sm');
    expect(trigger).toHaveAttribute('data-variant', 'ghost');
    expect(trigger).toHaveAttribute('data-color', 'neutral');

    await user.click(trigger);

    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(trigger).toHaveAttribute('data-open', '');
    expect(input).toHaveFocus();
  });

  it('allows an explicit anchor to override the input group', async () => {
    const user = userEvent.setup();
    const anchor = document.createElement('div');
    const measureAnchor = vi.spyOn(anchor, 'getBoundingClientRect');
    render(<FloatingCombobox anchor={anchor} />);
    const measureGroup = vi.spyOn(screen.getByTestId('fruit-group'), 'getBoundingClientRect');

    await user.click(screen.getByRole('button', { name: 'Toggle fruit options' }));

    await waitFor(() => expect(measureAnchor).toHaveBeenCalled());
    expect(measureGroup).not.toHaveBeenCalled();
  });

  it('anchors to the input without a group and opens with the keyboard', async () => {
    const user = userEvent.setup();
    render(
      <Combobox.Root>
        <Combobox.Input aria-label='Fruit' />
        <Combobox.Popup>
          <Combobox.Item value='apple'>Apple</Combobox.Item>
        </Combobox.Popup>
      </Combobox.Root>,
    );
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    const measureInput = vi.spyOn(input, 'getBoundingClientRect');

    await user.tab();
    await user.keyboard('{ArrowDown}');

    await waitFor(() => expect(measureInput).toHaveBeenCalled());
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(input).toHaveFocus();
  });

  it('renders a field-aware, sized input', () => {
    render(
      <Field.Root
        required
        invalid
      >
        <Field.Label>Fruit</Field.Label>
        <Combobox.Root>
          <Combobox.Input size='lg' />
          <Combobox.Popup>
            <Combobox.Item value='apple'>Apple</Combobox.Item>
          </Combobox.Popup>
        </Combobox.Root>
        <Field.Error>Choose a fruit</Field.Error>
      </Field.Root>,
    );

    const input = screen.getByRole('combobox', { name: 'Fruit' });
    expect(input).toHaveClass('cl-input', 'cl-combobox-input');
    expect(input).toHaveAttribute('data-size', 'lg');
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Choose a fruit');
  });

  it('opens a floating popup when the user types', async () => {
    const user = userEvent.setup();
    render(<FloatingCombobox />);

    await user.type(screen.getByRole('combobox', { name: 'Fruit' }), 'a');

    const listbox = screen.getByRole('listbox');
    const popup = listbox.querySelector('.cl-combobox-popup');
    const viewport = popup?.querySelector('.cl-combobox-viewport');
    expect(listbox).toHaveClass('cl-combobox-positioner');
    expect(popup).toBeInTheDocument();
    expect(viewport).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Apple' }).closest('.cl-combobox-viewport')).toBe(viewport);
  });

  it('opens its options when the input is clicked', async () => {
    const user = userEvent.setup();
    render(<FloatingCombobox />);

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));

    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('selects an option and restores its label to the input', async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<FloatingCombobox onValueChange={onValueChange} />);

    const input = screen.getByRole('combobox', { name: 'Fruit' });
    await user.type(input, 'b');
    await user.click(screen.getByRole('option', { name: 'Banana' }));

    expect(onValueChange).toHaveBeenCalledWith('banana');
    expect(input).toHaveValue('Banana');
    expect(input).toHaveFocus();
  });

  it('supports keyboard selection', async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<FloatingCombobox onValueChange={onValueChange} />);

    const input = screen.getByRole('combobox', { name: 'Fruit' });
    await user.type(input, 'a');
    await user.keyboard('{Enter}');

    expect(onValueChange).toHaveBeenCalledWith('apple');
  });

  it('discards search text on dismiss without changing the selected value', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<FloatingCombobox onValueChange={onValueChange} />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    await user.type(input, 'a');
    await user.keyboard('{Enter}');
    await user.type(input, ' not a fruit');
    await user.keyboard('{Escape}');

    expect(input).toHaveValue('Apple');
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('apple');
  });

  it('keeps the selected label while reopening the unfiltered collection', async () => {
    const user = userEvent.setup();
    render(
      <Combobox.Root
        items={['Apple', 'Banana']}
        itemToStringLabel={item => item}
      >
        <Combobox.Input aria-label='Fruit' />
        <Combobox.Trigger aria-label='Show fruits' />
        <Combobox.Popup>
          <Combobox.Empty>No matches</Combobox.Empty>
          <Combobox.Collection>
            {(item: string) => (
              <Combobox.Item
                key={item}
                value={item}
              >
                {item}
              </Combobox.Item>
            )}
          </Combobox.Collection>
        </Combobox.Popup>
      </Combobox.Root>,
    );
    const input = screen.getByRole('combobox');
    await user.type(input, 'Ban');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await user.click(screen.getByRole('option', { name: 'Banana' }));
    await user.click(screen.getByRole('button', { name: 'Show fruits' }));
    expect(input).toHaveValue('Banana');
    expect(screen.getAllByRole('option')).toHaveLength(2);
    await user.type(input, 'unknown');
    expect(screen.getByText('No matches')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('Banana');
  });

  it('styles disabled options and prevents their selection', async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Combobox.Root
        open
        onValueChange={onValueChange}
      >
        <Combobox.Input aria-label='Fruit' />
        <Combobox.Popup>
          <Combobox.Item
            value='apple'
            disabled
          >
            Apple
          </Combobox.Item>
        </Combobox.Popup>
      </Combobox.Root>,
    );

    const option = screen.getByRole('option', { name: 'Apple' });
    expect(option).toHaveClass('cl-combobox-item');
    expect(option).toHaveAttribute('aria-disabled', 'true');
    await user.click(option);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('defaults to the ghost Input variant inside an input group', () => {
    render(
      <Combobox.Root open>
        <InputGroup.Root size='lg'>
          <InputGroup.Start>
            <Icon glyph={MagnifyingGlass} />
          </InputGroup.Start>
          <Combobox.Input
            aria-label='Search countries'
            placeholder='Search country or code'
          />
        </InputGroup.Root>
        <Combobox.List>
          <Combobox.Item value='us'>United States</Combobox.Item>
        </Combobox.List>
      </Combobox.Root>,
    );

    expect(screen.getByRole('combobox', { name: 'Search countries' })).toHaveClass('cl-input', 'cl-combobox-input');
    expect(screen.getByRole('combobox', { name: 'Search countries' })).toHaveAttribute('data-size', 'lg');
    expect(screen.getByRole('combobox', { name: 'Search countries' })).toHaveAttribute('data-variant', 'ghost');
    expect(screen.getByRole('listbox')).toHaveClass('cl-combobox-list');
    expect(screen.getByRole('option', { name: 'United States' })).toHaveClass('cl-combobox-item');
  });

  it('composes an option from media, label and detail parts', async () => {
    const user = userEvent.setup();
    render(
      <Combobox.Root>
        <Combobox.Input aria-label='Country' />
        <Combobox.Popup>
          <Combobox.Item
            value='dz'
            label='Algeria'
          >
            <Combobox.Media data-testid='flag'>🇩🇿</Combobox.Media>
            <Combobox.Label>Algeria</Combobox.Label>
            <Combobox.Detail>+213</Combobox.Detail>
          </Combobox.Item>
        </Combobox.Popup>
      </Combobox.Root>,
    );

    await user.click(screen.getByRole('combobox', { name: 'Country' }));

    const option = screen.getByRole('option', { name: /Algeria/ });
    expect(screen.getByTestId('flag')).toHaveClass('cl-combobox-item-media');
    expect(option).toContainElement(screen.getByText('Algeria', { selector: '.cl-combobox-item-label' }));
    expect(option).toContainElement(screen.getByText('+213', { selector: '.cl-combobox-item-detail' }));
  });

  it('renders the empty state as a styled status region', () => {
    render(
      <Combobox.Root
        inline
        open
        items={[]}
        itemToStringLabel={item => item}
      >
        <Combobox.Input aria-label='Fruit' />
        <Combobox.Empty>No matches</Combobox.Empty>
      </Combobox.Root>,
    );

    expect(screen.getByRole('status')).toHaveClass('cl-combobox-empty');
    expect(screen.getByRole('status')).toHaveTextContent('No matches');
  });

  function ClearableCombobox(props?: { onValueChange?: (value: string | null) => void }) {
    return (
      <Combobox.Root
        defaultValue='apple'
        defaultInputValue='Apple'
        onValueChange={props?.onValueChange}
      >
        <Combobox.InputGroup>
          <Combobox.Input aria-label='Fruit' />
          <InputGroup.End>
            <Combobox.Clear />
            <Combobox.Trigger aria-label='Toggle fruit options' />
          </InputGroup.End>
        </Combobox.InputGroup>
        <Combobox.Popup>
          <Combobox.Item
            value='apple'
            label='Apple'
          >
            Apple
          </Combobox.Item>
        </Combobox.Popup>
      </Combobox.Root>
    );
  }

  it('clears the input and selection from the Clear button and keeps focus on the input', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<ClearableCombobox onValueChange={onValueChange} />);

    await user.click(screen.getByRole('button', { name: 'Clear' }));

    expect(onValueChange).toHaveBeenCalledWith(null);
    expect(screen.getByRole('combobox', { name: 'Fruit' })).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Fruit' })).toHaveFocus();
  });

  it('renders Clear only while there is an input value or a selection', async () => {
    const user = userEvent.setup();
    render(
      <Combobox.Root>
        <Combobox.InputGroup>
          <Combobox.Input aria-label='Fruit' />
          <InputGroup.End>
            <Combobox.Clear />
          </InputGroup.End>
        </Combobox.InputGroup>
      </Combobox.Root>,
    );

    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    await user.type(screen.getByRole('combobox', { name: 'Fruit' }), 'a');
    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument();
  });

  it('keeps the trigger toggling the list with its own name while there is text', async () => {
    const user = userEvent.setup();
    render(<ClearableCombobox />);

    const trigger = screen.getByRole('button', { name: 'Toggle fruit options' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  describe('chips', () => {
    const FRUITS = ['Apple', 'Banana', 'Cherry'];

    function ChipsCombobox(props: {
      defaultValue?: string[];
      removeLabel?: (value: string) => string;
      chipsLabel?: string;
      onChipKeyDown?: () => void;
      disabled?: boolean;
    }) {
      return (
        <Combobox.Root
          multiple
          items={FRUITS}
          itemToStringLabel={fruit => fruit}
          defaultValue={props.defaultValue}
          disabled={props.disabled}
        >
          <Combobox.Chips
            data-testid='chips'
            aria-label={props.chipsLabel}
          >
            <Combobox.Value>
              {(values: string[]) =>
                values.map(fruit => (
                  <Combobox.Chip
                    key={fruit}
                    value={fruit}
                    removeLabel={props.removeLabel?.(fruit)}
                    onKeyDown={props.onChipKeyDown}
                  />
                ))
              }
            </Combobox.Value>
            <Combobox.Input aria-label='Fruits' />
          </Combobox.Chips>
          <Combobox.Popup>
            <Combobox.Collection>
              {(fruit: string) => (
                <Combobox.Item
                  key={fruit}
                  value={fruit}
                >
                  {fruit}
                </Combobox.Item>
              )}
            </Combobox.Collection>
          </Combobox.Popup>
        </Combobox.Root>
      );
    }

    it('renders the chips area as an input group with a ghost input', () => {
      render(<ChipsCombobox defaultValue={['Apple']} />);

      const chips = screen.getByTestId('chips');
      expect(chips).toHaveClass('cl-combobox-chips', 'cl-input-group');
      expect(screen.getByRole('toolbar')).toBe(chips);
      expect(screen.getByRole('combobox', { name: 'Fruits' })).toHaveAttribute('data-variant', 'ghost');
    });

    it('blocks typing and chip removal when disabled', async () => {
      const user = userEvent.setup();
      render(
        <ChipsCombobox
          disabled
          defaultValue={['Apple']}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Remove Apple' }));

      expect(screen.getByRole('combobox', { name: 'Fruits' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Remove Apple' })).toBeDisabled();
      expect(screen.getByTestId('chips')).toHaveAttribute('data-disabled');
    });

    it('takes disabled from a Field around it', () => {
      render(
        <Field.Root disabled>
          <ChipsCombobox defaultValue={['Apple']} />
        </Field.Root>,
      );

      expect(screen.getByRole('button', { name: 'Remove Apple' })).toBeDisabled();
    });

    it('names the chips area only while it holds chips', async () => {
      const user = userEvent.setup();
      render(
        <ChipsCombobox
          defaultValue={['Apple']}
          chipsLabel='Selected fruits'
        />,
      );

      expect(screen.getByRole('toolbar', { name: 'Selected fruits' })).toBe(screen.getByTestId('chips'));

      await user.click(screen.getByRole('button', { name: 'Remove Apple' }));

      expect(screen.getByTestId('chips')).not.toHaveAttribute('aria-label');
    });

    it('names the chips area after the Field label around it', () => {
      render(
        <Field.Root>
          <Field.Label>Fruits</Field.Label>
          <ChipsCombobox defaultValue={['Apple']} />
        </Field.Root>,
      );

      expect(screen.getByRole('toolbar', { name: 'Fruits' })).toBe(screen.getByTestId('chips'));
    });

    it('keeps chip keyboard removal when a chip is given its own key handler', async () => {
      const user = userEvent.setup();
      const onChipKeyDown = vi.fn();
      render(
        <ChipsCombobox
          defaultValue={['Apple', 'Banana']}
          onChipKeyDown={onChipKeyDown}
        />,
      );

      await user.click(screen.getByRole('combobox', { name: 'Fruits' }));
      await user.keyboard('{ArrowLeft}{Delete}');

      expect(onChipKeyDown).toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: 'Remove Banana' })).not.toBeInTheDocument();
    });

    it('adds a chip for each selected item', async () => {
      const user = userEvent.setup();
      render(<ChipsCombobox />);

      await user.click(screen.getByRole('combobox', { name: 'Fruits' }));
      await user.click(screen.getByRole('option', { name: 'Apple' }));
      await user.click(screen.getByRole('option', { name: 'Cherry' }));

      const chips = screen.getByTestId('chips').querySelectorAll('.cl-combobox-chip');
      expect(Array.from(chips, chip => chip.getAttribute('data-value'))).toEqual(['Apple', 'Cherry']);
    });

    it('labels each remove button and removes its chip', async () => {
      const user = userEvent.setup();
      render(<ChipsCombobox defaultValue={['Apple', 'Banana']} />);

      await user.click(screen.getByRole('button', { name: 'Remove Apple' }));

      expect(screen.queryByRole('button', { name: 'Remove Apple' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Remove Banana' })).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Fruits' })).toHaveFocus();
    });

    it('takes a localized remove label', () => {
      render(
        <ChipsCombobox
          defaultValue={['Apple']}
          removeLabel={() => 'Retirer'}
        />,
      );

      expect(screen.getByRole('button', { name: 'Retirer Apple' })).toBeInTheDocument();
    });

    it('labels a chip with its value by default', () => {
      render(<ChipsCombobox defaultValue={['Apple']} />);

      const chip = screen.getByTestId('chips').querySelector('.cl-combobox-chip');
      expect(chip?.querySelector('.cl-combobox-chip-label')).toHaveTextContent('Apple');
    });

    it('puts media before the label when the chip is composed', () => {
      render(
        <Combobox.Root
          multiple
          items={FRUITS}
          itemToStringLabel={fruit => fruit}
          defaultValue={['Apple']}
        >
          <Combobox.Chips data-testid='chips'>
            <Combobox.Chip value='Apple'>
              <Combobox.ChipMedia data-testid='media'>
                <Icon glyph={MagnifyingGlass} />
              </Combobox.ChipMedia>
              <Combobox.ChipLabel>Apple</Combobox.ChipLabel>
            </Combobox.Chip>
            <Combobox.Input aria-label='Fruits' />
          </Combobox.Chips>
        </Combobox.Root>,
      );

      const chip = screen.getByTestId('chips').querySelector('.cl-combobox-chip');
      expect(Array.from(chip?.children ?? [], child => child.classList[1])).toEqual([
        'cl-combobox-chip-media',
        'cl-combobox-chip-label',
        'cl-combobox-chip-remove',
      ]);
      expect(screen.getByRole('button', { name: 'Remove Apple' })).toBeInTheDocument();
    });

    it('names the remove button from the chip label, not the value', () => {
      render(
        <Combobox.Root
          multiple
          defaultValue={['org_1']}
        >
          <Combobox.Chips>
            <Combobox.Chip value='org_1'>
              <Combobox.ChipLabel>Clerk</Combobox.ChipLabel>
            </Combobox.Chip>
            <Combobox.Input aria-label='Organizations' />
          </Combobox.Chips>
        </Combobox.Root>,
      );

      expect(screen.getByRole('button', { name: 'Remove Clerk' })).toBeInTheDocument();
    });

    it('wraps plain text children in the label so the remove button is named', () => {
      render(
        <Combobox.Root
          multiple
          defaultValue={['org_1']}
        >
          <Combobox.Chips>
            <Combobox.Chip value='org_1'>Clerk</Combobox.Chip>
            <Combobox.Input aria-label='Organizations' />
          </Combobox.Chips>
        </Combobox.Root>,
      );

      expect(screen.getByRole('button', { name: 'Remove Clerk' })).toBeInTheDocument();
      expect(screen.getByText('Clerk')).toHaveClass('cl-combobox-chip-label');
    });

    it('hides chip media from assistive tech', () => {
      render(
        <Combobox.Root
          multiple
          defaultValue={['Apple']}
        >
          <Combobox.Chips>
            <Combobox.Chip value='Apple'>
              <Combobox.ChipMedia data-testid='media'>A</Combobox.ChipMedia>
              <Combobox.ChipLabel>Apple</Combobox.ChipLabel>
            </Combobox.Chip>
            <Combobox.Input aria-label='Fruits' />
          </Combobox.Chips>
        </Combobox.Root>,
      );

      expect(screen.getByTestId('media')).toHaveAttribute('aria-hidden', 'true');
    });

    it('positions the popup against the chips area', async () => {
      const user = userEvent.setup();
      render(<ChipsCombobox />);
      const measureChips = vi.spyOn(screen.getByTestId('chips'), 'getBoundingClientRect');

      await user.click(screen.getByRole('combobox', { name: 'Fruits' }));

      await waitFor(() => expect(measureChips).toHaveBeenCalled());
    });
  });

  it('selects every item from a select-all row that shows a check when all and a dash when some', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Combobox.Root
        multiple
        defaultValue={['apple']}
        onValueChange={onValueChange}
        openOnInputClick
      >
        <Combobox.Input aria-label='Fruit' />
        <Combobox.Popup>
          <Combobox.SelectAll label='Select all' />
          <Combobox.Separator data-testid='separator' />
          <Combobox.Item value='apple'>Apple</Combobox.Item>
          <Combobox.Item value='banana'>Banana</Combobox.Item>
        </Combobox.Popup>
      </Combobox.Root>,
    );

    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));
    const selectAll = screen.getByRole('option', { name: 'Select all' });
    expect(selectAll).toHaveClass('cl-combobox-select-all');
    expect(screen.getByTestId('separator')).toHaveClass('cl-combobox-separator');
    expect(selectAll).toHaveAttribute('data-indeterminate', '');
    expect(selectAll.querySelector('.cl-combobox-select-all-indicator[data-state="checked"]')).toBeInTheDocument();
    expect(
      selectAll.querySelector('.cl-combobox-select-all-indicator[data-state="indeterminate"]'),
    ).toBeInTheDocument();

    await user.click(selectAll);
    expect(selectAll).toHaveAttribute('data-checked', '');
    expect(onValueChange).toHaveBeenLastCalledWith(['apple', 'banana']);
  });
});
