import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { bindCreateFixtures } from '@/test/create-fixtures';

import { PhoneInput } from '..';

const { createFixtures } = bindCreateFixtures('SignUp');

const renderPhoneInput = async (initialValue: string) => {
  const { wrapper } = await createFixtures();
  const onValueChange = vi.fn();

  const ControlledPhoneInput = () => {
    const [value, setValue] = React.useState(initialValue);
    return (
      <PhoneInput
        aria-label='Phone number'
        value={value}
        onChange={e => {
          setValue(e.target.value);
          onValueChange(e.target.value);
        }}
      />
    );
  };

  render(<ControlledPhoneInput />, { wrapper });
  return { input: screen.getByRole<HTMLInputElement>('textbox', { name: 'Phone number' }), onValueChange };
};

const editAt = async (initialValue: string, caret: number, keys: string) => {
  const user = userEvent.setup();
  const { input, onValueChange } = await renderPhoneInput(initialValue);
  await user.click(input);
  input.setSelectionRange(caret, caret);
  await user.keyboard(keys);
  return { input, onValueChange };
};

const withCaret = (input: HTMLInputElement) =>
  `${input.value.slice(0, input.selectionStart ?? 0)}|${input.value.slice(input.selectionStart ?? 0)}`;

describe('PhoneInput', () => {
  it('replaces a digit in the middle of the number', async () => {
    const { input, onValueChange } = await editAt('+14155950132', 8, '{Backspace}5');

    expect(withCaret(input)).toBe('(415) 55|5-0132');
    expect(onValueChange).toHaveBeenLastCalledWith('+14155550132');
  });

  it('keeps consecutive digits together when the separators move', async () => {
    const { input, onValueChange } = await editAt('+141555013', 8, '12');

    expect(withCaret(input)).toBe('(415) 551-2|013');
    expect(onValueChange).toHaveBeenLastCalledWith('+14155512013');
  });

  it('keeps the caret at the end while typing at the end', async () => {
    const { input } = await editAt('+1415555013', 13, '2');

    expect(withCaret(input)).toBe('(415) 555-0132|');
  });

  it('deletes backwards across a separator', async () => {
    const { input } = await editAt('+14155550132', 6, '{Backspace}{Backspace}');

    expect(withCaret(input)).toBe('(41|5) 550-132');
  });

  it('deletes forwards across a separator', async () => {
    const { input } = await editAt('+14155950132', 4, '{Delete}{Delete}');

    expect(withCaret(input)).toBe('(415) |950-132');
  });

  it('keeps the caret in place when a typed character is rejected', async () => {
    const { input, onValueChange } = await editAt('+14155550132', 8, 'x');

    expect(withCaret(input)).toBe('(415) 55|5-0132');
    expect(onValueChange).toHaveBeenLastCalledWith('+14155550132');
  });

  it('does not move the selection of an input that is filled without focus', async () => {
    const { input } = await renderPhoneInput('');
    const setSelectionRange = vi.spyOn(input, 'setSelectionRange');

    fireEvent.change(input, { target: { value: '4155550132' } });

    expect(input).toHaveValue('(415) 555-0132');
    expect(setSelectionRange).not.toHaveBeenCalled();
  });
});
