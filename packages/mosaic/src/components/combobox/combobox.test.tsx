import { screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { clear, click, hover, press, query, render, type, waitFor } from '../../__tests__/testing';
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
  it('reads defaults from InputContext, with own props winning', async () => {
    await render(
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
    const fruit = query.combobox('Fruit');
    expect(fruit).toHaveAttribute('data-size', 'lg');
    expect(fruit).toHaveAttribute('data-variant', 'ghost');
    expect(query.combobox('Vegetable')).toHaveAttribute('data-size', 'sm');
  });

  it('lets its input set its own size in a group', async () => {
    await render(
      <Combobox.Root>
        <Combobox.InputGroup size='sm'>
          <Combobox.Input
            aria-label='Fruit'
            size='lg'
          />
        </Combobox.InputGroup>
      </Combobox.Root>,
    );
    expect(query.combobox('Fruit')).toHaveAttribute('data-size', 'lg');
  });

  it.each([undefined, 'ghost', 'default'] as const)('supports the %s variant outside a group', async variant => {
    await render(
      <Combobox.Root>
        <Combobox.Input
          aria-label='Fruit'
          variant={variant}
        />
      </Combobox.Root>,
    );
    expect(query.combobox()).toHaveAttribute('data-variant', variant ?? 'default');
  });

  it('respects an explicit default variant inside a group', async () => {
    await render(
      <Combobox.Root>
        <InputGroup.Root>
          <Combobox.Input
            aria-label='Fruit'
            variant='default'
          />
        </InputGroup.Root>
      </Combobox.Root>,
    );
    expect(query.combobox()).toHaveAttribute('data-variant', 'default');
  });

  it('removes the check and selection when the input is cleared', async () => {
    const onValueChange = vi.fn();
    await render(<FloatingCombobox onValueChange={onValueChange} />);
    await click(query.button('Toggle fruit options'));
    await click(query.option('Apple'));
    await clear(query.combobox());
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    expect(screen.getByTestId('apple-check')).not.toHaveAttribute('data-selected');
    expect(query.option('Apple')).toHaveAttribute('aria-selected', 'false');
    await press.Escape();
    expect(query.combobox()).toHaveValue('');
  });
  it('keeps the check on the selection while another option is highlighted', async () => {
    await render(<FloatingCombobox />);
    const trigger = query.button('Toggle fruit options');
    await click(trigger);
    expect(screen.getByTestId('apple-check')).not.toHaveAttribute('data-selected');
    await click(query.option('Apple'));
    await click(trigger);
    await hover(query.option('Banana'));
    expect(screen.getByTestId('apple-check')).toBeVisible();
    expect(screen.getByTestId('apple-check')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('apple-check')).toHaveAttribute('data-selected', '');
    expect(screen.getByTestId('banana-check')).not.toHaveAttribute('data-selected');
    expect(query.option('Apple')).toHaveAttribute('aria-selected', 'true');
    await click(query.option('Banana'));
    await click(trigger);
    expect(screen.getByTestId('banana-check')).toHaveAttribute('data-selected', '');
    expect(screen.getByTestId('apple-check')).not.toHaveAttribute('data-selected');
  });
  it('positions the popup against the full input group', async () => {
    await render(<FloatingCombobox />);
    const measureGroup = vi.spyOn(screen.getByTestId('fruit-group'), 'getBoundingClientRect');

    await click(query.button('Toggle fruit options'));

    await waitFor(() => expect(measureGroup).toHaveBeenCalled());
    expect(query.combobox('Fruit')).toHaveFocus();
  });

  it('stays open when the input group padding is pressed', async () => {
    await render(<FloatingCombobox />);
    const input = query.combobox('Fruit');
    await click(query.button('Toggle fruit options'));

    await click(screen.getByTestId('fruit-group'));

    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveFocus();
  });

  it('opens its options from a composed trigger', async () => {
    await render(<FloatingCombobox />);

    const input = query.combobox('Fruit');
    const trigger = query.button('Toggle fruit options');
    expect(trigger).toHaveClass('cl-button', 'cl-combobox-trigger');
    expect(trigger).toHaveAttribute('data-size', 'sm');
    expect(trigger).toHaveAttribute('data-variant', 'ghost');
    expect(trigger).toHaveAttribute('data-color', 'neutral');

    await click(trigger);

    expect(query.listbox()).toBeInTheDocument();
    expect(trigger).toHaveAttribute('data-open', '');
    expect(input).toHaveFocus();
  });

  it('allows an explicit anchor to override the input group', async () => {
    const anchor = document.createElement('div');
    const measureAnchor = vi.spyOn(anchor, 'getBoundingClientRect');
    await render(<FloatingCombobox anchor={anchor} />);
    const measureGroup = vi.spyOn(screen.getByTestId('fruit-group'), 'getBoundingClientRect');

    await click(query.button('Toggle fruit options'));

    await waitFor(() => expect(measureAnchor).toHaveBeenCalled());
    expect(measureGroup).not.toHaveBeenCalled();
  });

  it('anchors to the input without a group and opens with the keyboard', async () => {
    await render(
      <Combobox.Root>
        <Combobox.Input aria-label='Fruit' />
        <Combobox.Popup>
          <Combobox.Item value='apple'>Apple</Combobox.Item>
        </Combobox.Popup>
      </Combobox.Root>,
    );
    const input = query.combobox('Fruit');
    const measureInput = vi.spyOn(input, 'getBoundingClientRect');

    await press.Tab();
    await press.ArrowDown();

    await waitFor(() => expect(measureInput).toHaveBeenCalled());
    expect(query.listbox()).toBeInTheDocument();
    expect(input).toHaveFocus();
  });

  it('renders a field-aware, sized input', async () => {
    await render(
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

    const input = query.combobox('Fruit');
    expect(input).toHaveClass('cl-input', 'cl-combobox-input');
    expect(input).toHaveAttribute('data-size', 'lg');
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Choose a fruit');
  });

  it('opens a floating popup when the user types', async () => {
    await render(<FloatingCombobox />);

    await type('a', query.combobox('Fruit'));

    const listbox = query.listbox();
    const popup = listbox.querySelector('.cl-combobox-popup');
    const viewport = popup?.querySelector('.cl-combobox-viewport');
    expect(listbox).toHaveClass('cl-combobox-positioner');
    expect(popup).toBeInTheDocument();
    expect(viewport).toBeInTheDocument();
    expect(query.option('Apple').closest('.cl-combobox-viewport')).toBe(viewport);
  });

  it('opens its options when the input is clicked', async () => {
    await render(<FloatingCombobox />);

    await click(query.combobox('Fruit'));

    expect(query.listbox()).toBeInTheDocument();
  });

  it('selects an option and restores its label to the input', async () => {
    const onValueChange = vi.fn();
    await render(<FloatingCombobox onValueChange={onValueChange} />);

    const input = query.combobox('Fruit');
    await type('b', input);
    await click(query.option('Banana'));

    expect(onValueChange).toHaveBeenCalledWith('banana');
    expect(input).toHaveValue('Banana');
    expect(input).toHaveFocus();
  });

  it('supports keyboard selection', async () => {
    const onValueChange = vi.fn();
    await render(<FloatingCombobox onValueChange={onValueChange} />);

    const input = query.combobox('Fruit');
    await type('a', input);
    await press.Enter();

    expect(onValueChange).toHaveBeenCalledWith('apple');
  });

  it('discards search text on dismiss without changing the selected value', async () => {
    const onValueChange = vi.fn();
    await render(<FloatingCombobox onValueChange={onValueChange} />);
    const input = query.combobox('Fruit');
    await type('a', input);
    await press.Enter();
    await type(' not a fruit', input);
    await press.Escape();

    expect(input).toHaveValue('Apple');
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('apple');
  });

  it('keeps the selected label while reopening the unfiltered collection', async () => {
    await render(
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
    const input = query.combobox();
    await type('Ban', input);
    expect(query.option.all()).toHaveLength(1);
    await click(query.option('Banana'));
    await click(query.button('Show fruits'));
    expect(input).toHaveValue('Banana');
    expect(query.option.all()).toHaveLength(2);
    await type('unknown', input);
    expect(query.text('No matches')).toBeInTheDocument();
    await press.Escape();
    expect(input).toHaveValue('Banana');
  });

  it('styles disabled options and prevents their selection', async () => {
    const onValueChange = vi.fn();
    await render(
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

    const option = query.option('Apple');
    expect(option).toHaveClass('cl-combobox-item');
    expect(option).toHaveAttribute('aria-disabled', 'true');
    await click(option);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('defaults to the ghost Input variant inside an input group', async () => {
    await render(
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

    expect(query.combobox('Search countries')).toHaveClass('cl-input', 'cl-combobox-input');
    expect(query.combobox('Search countries')).toHaveAttribute('data-size', 'lg');
    expect(query.combobox('Search countries')).toHaveAttribute('data-variant', 'ghost');
    expect(query.listbox()).toHaveClass('cl-combobox-list');
    expect(query.option('United States')).toHaveClass('cl-combobox-item');
  });

  it('composes an option from media, label and detail parts', async () => {
    await render(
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

    await click(query.combobox('Country'));

    const option = query.option(/Algeria/);
    expect(screen.getByTestId('flag')).toHaveClass('cl-combobox-item-media');
    expect(option).toContainElement(screen.getByText('Algeria', { selector: '.cl-combobox-item-label' }));
    expect(option).toContainElement(screen.getByText('+213', { selector: '.cl-combobox-item-detail' }));
  });

  it('renders the empty state as a styled status region', async () => {
    await render(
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

    expect(query.status()).toHaveClass('cl-combobox-empty');
    expect(query.status()).toHaveTextContent('No matches');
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
    const onValueChange = vi.fn();
    await render(<ClearableCombobox onValueChange={onValueChange} />);

    await click(query.button('Clear'));

    expect(onValueChange).toHaveBeenCalledWith(null);
    expect(query.combobox('Fruit')).toHaveValue('');
    expect(query.combobox('Fruit')).toHaveFocus();
  });

  it('renders Clear only while there is an input value or a selection', async () => {
    await render(
      <Combobox.Root>
        <Combobox.InputGroup>
          <Combobox.Input aria-label='Fruit' />
          <InputGroup.End>
            <Combobox.Clear />
          </InputGroup.End>
        </Combobox.InputGroup>
      </Combobox.Root>,
    );

    expect(query.button.maybe('Clear')).toBeNull();
    await type('a', query.combobox('Fruit'));
    expect(query.button('Clear')).toBeInTheDocument();
  });

  it('keeps the trigger toggling the list with its own name while there is text', async () => {
    await render(<ClearableCombobox />);

    const trigger = query.button('Toggle fruit options');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    await click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});
