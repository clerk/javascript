import { screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, paste, press, query, render, type, waitFor } from '../../__tests__/testing';
import { Field } from '../field';
import { PhoneInput } from './phone-input';

const labels = {
  countryTriggerLabel: 'Country, {country}',
  countryPopupLabel: 'Choose a country',
  countrySearchLabel: 'Search countries',
};

describe('Mosaic PhoneInput', () => {
  it('opens the country picker from the keyboard and restores focus when dismissed', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
      />,
    );
    const trigger = query.button('Country, United States');

    await press.Tab();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveTextContent('🇺🇸');
    await press.Enter();
    await waitFor(() => expect(query.combobox('Search countries')).toHaveFocus());
    await press.Escape();

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('focuses the country search when opened with a pointer', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
      />,
    );

    await click(query.button('Country, United States'));

    await waitFor(() => expect(query.combobox('Search countries')).toHaveFocus());
  });

  it('shows Search as the default country search placeholder', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
      />,
    );

    await click(query.button('Country, United States'));

    expect(query.dialog('Choose a country')).toBeInTheDocument();
    expect(query.combobox('Search countries')).toHaveAttribute('placeholder', 'Search');
  });

  it('uses custom accessible names for the country trigger, popup, and search', async () => {
    await render(
      <PhoneInput
        aria-label='Phone number'
        countryTriggerLabel='{country} selected'
        countryPopupLabel='Pick a region'
        countrySearchLabel='Filter regions'
      />,
    );

    await click(query.button('United States selected'));

    expect(query.dialog('Pick a region')).toBeInTheDocument();
    await type('Greece', query.combobox('Filter regions'));
    await press.ArrowDown();
    await press.Enter();

    expect(query.button('Greece selected')).toBeInTheDocument();
  });

  it('uses a custom country search placeholder', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
        countrySearchPlaceholder='Find a country'
      />,
    );

    await click(query.button('Country, United States'));

    expect(query.combobox('Search countries')).toHaveAttribute('placeholder', 'Find a country');
  });

  it('forwards object refs and clears them on unmount', async () => {
    const ref = React.createRef<HTMLInputElement>();
    const { unmount } = await render(
      <PhoneInput
        {...labels}
        ref={ref}
        aria-label='Phone number'
      />,
    );
    expect(ref.current).toBe(query.textbox());
    unmount();
    expect(ref.current).toBeNull();
  });

  it('forwards callback refs and clears them on unmount', async () => {
    const ref = vi.fn();
    const { unmount } = await render(
      <PhoneInput
        {...labels}
        ref={ref}
        aria-label='Phone number'
      />,
    );
    expect(ref).toHaveBeenLastCalledWith(query.textbox());
    unmount();
    expect(ref).toHaveBeenLastCalledWith(null);
  });

  it.each(['sm', 'md', 'lg'] as const)(
    'opens and dismisses the country picker with Space for a %s input',
    async size => {
      await render(
        <PhoneInput
          {...labels}
          size={size}
          aria-label='Phone number'
        />,
      );
      const trigger = query.button('Country, United States');

      await press.Tab();
      expect(trigger).toHaveFocus();
      await press.Space();
      await waitFor(() => expect(query.combobox('Search countries')).toHaveFocus());
      await press.Escape();

      await waitFor(() => expect(trigger).toHaveFocus());
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    },
  );
  it('renders a telephone input with the default country and calling code', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
      />,
    );

    const input = query.textbox('Phone number');
    expect(input).toHaveAttribute('type', 'tel');
    expect(input).toHaveAttribute('autocomplete', 'tel-national');
    const countryTrigger = query.button('Country, United States');
    expect(countryTrigger).toBeInTheDocument();
    expect(query.text.maybe('us')).toBeNull();
    expect(document.querySelector('.cl-phone-input-divider')).toHaveAttribute('aria-hidden', 'true');
    expect(query.text('+1')).toBeInTheDocument();
  });

  it('starts on the given default country and dials the number with its code', async () => {
    const onValueChange = vi.fn();
    await render(
      <PhoneInput
        {...labels}
        defaultCountry='de'
        aria-label='Phone number'
        onValueChange={onValueChange}
      />,
    );

    expect(query.button('Country, Germany')).toBeInTheDocument();
    expect(query.text('+49')).toBeInTheDocument();

    await type('15123456789', query.textbox('Phone number'));

    expect(onValueChange).toHaveBeenLastCalledWith('+4915123456789');
  });

  it('prefers the number it is given over the default country', async () => {
    await render(
      <PhoneInput
        {...labels}
        defaultCountry='de'
        defaultValue='+18015550100'
        aria-label='Phone number'
      />,
    );

    expect(query.button('Country, United States')).toBeInTheDocument();
  });

  it('emits an E.164 value while displaying the national number', async () => {
    const onValueChange = vi.fn();
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
        onValueChange={onValueChange}
      />,
    );

    await type('202 555 0123', query.textbox('Phone number'));

    expect(query.textbox('Phone number')).toHaveValue('(202) 555-0123');
    expect(onValueChange).toHaveBeenLastCalledWith('+12025550123');
  });

  it('searches countries, preserves the number, and returns focus after selection', async () => {
    const onValueChange = vi.fn();
    const onCountryChange = vi.fn();
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
        defaultValue='+12025550123'
        onValueChange={onValueChange}
        onCountryChange={onCountryChange}
      />,
    );

    await click(query.button('Country, United States'));
    const searchInput = query.combobox('Search countries');
    await type('Greece', searchInput);
    expect(query.option(/Greece/)).toBeInTheDocument();
    await press.ArrowDown();
    await press.Enter();

    expect(query.button('Country, Greece')).toBeInTheDocument();
    expect(query.text('+30')).toBeInTheDocument();
    expect(onCountryChange).toHaveBeenCalledWith('gr');
    expect(onValueChange).toHaveBeenLastCalledWith('+302025550123');
    expect(query.textbox('Phone number')).toHaveFocus();
  });

  it('links the country search to its list and active item through selection', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
      />,
    );

    await click(query.button('Country, United States'));
    const searchInput = query.combobox('Search countries');
    const list = query.listbox();
    const item = query.option(/United Kingdom/);
    expect(list.id).toBeTruthy();
    expect(searchInput).toHaveAttribute('aria-controls', list.id);

    await press.ArrowDown();
    expect(item.id).toBeTruthy();
    expect(searchInput).toHaveAttribute('aria-activedescendant', item.id);

    await press.Enter();
    expect(query.button('Country, United Kingdom')).toBeInTheDocument();
    expect(query.textbox('Phone number')).toHaveFocus();
  });

  it('clears the country search when the popup is dismissed', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
      />,
    );

    await click(query.button('Country, United States'));
    await type('Greece', query.combobox('Search countries'));
    await press.Escape();
    await waitFor(() => expect(query.combobox.maybe('Search countries')).toBeNull());
    await click(query.button('Country, United States'));

    expect(query.combobox('Search countries')).toHaveValue('');
  });

  it('focuses the search when clicking its row after dismissing and reopening', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
      />,
    );

    await click(query.button('Country, United States'));
    await press.Escape();
    await waitFor(() => expect(query.combobox.maybe('Search countries')).toBeNull());
    await click(query.button('Country, United States'));

    const searchInput = query.combobox('Search countries');
    const searchRow = searchInput.closest('.cl-phone-input-country-search');
    if (!searchRow) {
      throw new Error('Country search row missing');
    }
    searchInput.blur();
    await click(searchRow);

    expect(searchInput).toHaveFocus();
  });

  it('focuses the phone input when clicking its group after the search is dismissed', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
      />,
    );
    const phoneInput = query.textbox('Phone number');
    const phoneGroup = phoneInput.closest('.cl-phone-input');
    if (!phoneGroup) {
      throw new Error('Phone input group missing');
    }

    await click(query.button('Country, United States'));
    await press.Escape();
    await waitFor(() => expect(query.combobox.maybe('Search countries')).toBeNull());
    await click(phoneGroup);

    expect(phoneInput).toHaveFocus();
  });

  it('clears the country search after a country is chosen', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
      />,
    );

    await click(query.button('Country, United States'));
    await type('Greece', query.combobox('Search countries'));
    await press.ArrowDown();
    await press.Enter();
    await click(query.button('Country, Greece'));

    expect(query.combobox('Search countries')).toHaveValue('');
  });

  it('renders the country list inside the popup', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
      />,
    );

    await click(query.button('Country, United States'));

    const popup = document.querySelector('.cl-phone-input-popup');
    const list = query.listbox();
    expect(popup).toBeInTheDocument();
    expect(popup).toContainElement(list);
  });

  it('builds each country item from the combobox item parts', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
      />,
    );

    await click(query.button('Country, United States'));
    await type('Algeria', query.combobox('Search countries'));

    const item = await query.option.wait(/Algeria/);
    expect(item).toHaveClass('cl-combobox-item', 'cl-phone-input-country-item');
    expect(item.querySelector('.cl-combobox-item-media')).toHaveTextContent('🇩🇿');
    expect(item.querySelector('.cl-combobox-item-label')).toHaveTextContent('Algeria');
    expect(item.querySelector('.cl-combobox-item-detail')).toHaveTextContent('+213');
  });

  it('keeps the country search in its own Field scope', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await render(
      <Field.Root>
        <Field.Label>Phone number</Field.Label>
        <PhoneInput {...labels} />
      </Field.Root>,
    );

    await click(query.button('Country, United States'));

    expect(query.combobox('Search countries')).toBeInTheDocument();
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('supports a single form control'));
  });

  it('parses a pasted international number', async () => {
    const onValueChange = vi.fn();
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
        onValueChange={onValueChange}
      />,
    );

    const input = query.textbox('Phone number');
    await click(input);
    await paste('+30 690 123 4567');

    expect(query.button('Country, Greece')).toBeInTheDocument();
    expect(input).toHaveValue('690 1234567');
    expect(onValueChange).toHaveBeenLastCalledWith('+306901234567');
  });

  it('keeps the caret after a digit inserted mid-number', async () => {
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
        defaultValue='+1202555012'
      />,
    );

    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Phone number' });
    await click(input);
    input.setSelectionRange(1, 1);
    await press('9');

    expect(input).toHaveValue('(920) 255-5012');
    expect(input.selectionStart).toBe(2);
  });

  it('stores only the digits it displays', async () => {
    const onValueChange = vi.fn();
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
        onValueChange={onValueChange}
      />,
    );

    const input = query.textbox('Phone number');
    await type('2025550123456789', input);

    expect(input).toHaveValue('(202) 555-01234567');
    expect(onValueChange).toHaveBeenLastCalledWith('+120255501234567');
  });

  it('caps a number without a pattern at the E.164 length', async () => {
    const onValueChange = vi.fn();
    await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
        defaultCountry='af'
        onValueChange={onValueChange}
      />,
    );

    const input = query.textbox('Phone number');
    await type('1234567890123456', input);

    expect(input).toHaveValue('1234567890123');
    expect(onValueChange).toHaveBeenLastCalledWith('+931234567890123');
  });

  it('keeps a chosen country that shares its calling code while a controlled number is typed', async () => {
    function ControlledPhoneInput() {
      const [value, setValue] = React.useState('');
      return (
        <PhoneInput
          {...labels}
          aria-label='Phone number'
          defaultCountry='ca'
          value={value}
          onValueChange={setValue}
        />
      );
    }
    await render(<ControlledPhoneInput />);

    await type('6045', query.textbox('Phone number'));

    expect(query.button('Country, Canada')).toBeInTheDocument();
  });

  it('follows an outside value from another calling code', async () => {
    const { rerender } = await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
        value='+12025550123'
      />,
    );

    await rerender(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
        value='+306901234567'
      />,
    );

    expect(query.button('Country, Greece')).toBeInTheDocument();
    expect(query.textbox('Phone number')).toHaveValue('690 1234567');
  });

  it('follows an outside value from another country with the same calling code', async () => {
    const { rerender } = await render(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
        value='+12025550123'
      />,
    );

    await rerender(
      <PhoneInput
        {...labels}
        aria-label='Phone number'
        value='+16045551234'
      />,
    );

    expect(query.button('Country, Canada')).toBeInTheDocument();
  });

  it('follows an outside value that restores a number typed earlier', async () => {
    function ControlledPhoneInput() {
      const [value, setValue] = React.useState('');
      return (
        <>
          <PhoneInput
            {...labels}
            aria-label='Phone number'
            value={value}
            onValueChange={setValue}
          />
          <button
            type='button'
            onClick={() => setValue('+306901234567')}
          >
            Use Greek number
          </button>
          <button
            type='button'
            onClick={() => setValue('+12025550123')}
          >
            Use US number
          </button>
        </>
      );
    }
    await render(<ControlledPhoneInput />);

    await type('2025550123', query.textbox('Phone number'));
    await click(query.button('Use Greek number'));
    await click(query.button('Use US number'));

    expect(query.button('Country, United States')).toBeInTheDocument();
    expect(query.textbox('Phone number')).toHaveValue('(202) 555-0123');
  });

  it('submits the normalized value through a hidden input', async () => {
    await render(
      <form data-testid='form'>
        <PhoneInput
          {...labels}
          name='phoneNumber'
          aria-label='Phone number'
        />
      </form>,
    );

    await type('2025550123', query.textbox('Phone number'));

    const form = screen.getByTestId('form');
    if (!(form instanceof HTMLFormElement)) {
      throw new Error('Expected a form element');
    }
    expect(new FormData(form).get('phoneNumber')).toBe('+12025550123');
  });

  it('inherits Field state and associates its label and messages with the telephone input', async () => {
    await render(
      <Field.Root
        disabled
        required
        invalid
      >
        <Field.Label>Phone number</Field.Label>
        <PhoneInput {...labels} />
        <Field.Error>Enter a valid phone number</Field.Error>
      </Field.Root>,
    );

    const input = query.textbox('Phone number');
    expect(input).toBeDisabled();
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a valid phone number');
    expect(query.button('Country, United States')).toBeDisabled();
  });

  it('supports controlled values', async () => {
    const onValueChange = vi.fn();
    await render(
      <PhoneInput
        {...labels}
        value='+12025550123'
        onValueChange={onValueChange}
        aria-label='Phone number'
      />,
    );

    const input = query.textbox('Phone number');
    expect(input).toHaveValue('(202) 555-0123');

    await type('4', input);

    expect(onValueChange).toHaveBeenLastCalledWith('+120255501234');
    expect(input).toHaveValue('(202) 555-0123');
  });
});
