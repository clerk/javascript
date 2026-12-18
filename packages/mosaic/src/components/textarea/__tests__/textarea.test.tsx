import React from 'react';
import { describe, expect, it } from 'vitest';

import { press, query, render, type } from '../../../__tests__/testing';
import { Field } from '../../field';
import { InputContext } from '../../input';
import { Textarea } from '../textarea';

function formValue(form: HTMLElement, name: string) {
  if (!(form instanceof HTMLFormElement)) {
    throw new Error('Expected a form');
  }
  return new FormData(form).get(name);
}

describe('Textarea', () => {
  it('inherits the input size and lets an explicit size override it', async () => {
    await render(
      <InputContext.Provider value={{ size: 'lg' }}>
        <Textarea aria-label='Notes' />
        <Textarea
          aria-label='Summary'
          size='sm'
        />
      </InputContext.Provider>,
    );
    expect(query.textbox('Notes')).toHaveAttribute('data-size', 'lg');
    expect(query.textbox('Summary')).toHaveAttribute('data-size', 'sm');
  });

  it('preserves styling and disabled state on a custom render element', async () => {
    await render(
      <Textarea
        disabled
        render={
          <textarea
            aria-label='Notes'
            className='custom'
          />
        }
      />,
    );
    const control = query.textbox('Notes');
    expect(control).toBeDisabled();
    expect(control).toHaveClass('custom', 'cl-textarea');
    expect(control).toHaveAttribute('data-disabled', '');
    expect(control).toHaveAttribute('data-size', 'md');
  });

  it('accepts multiple lines and submits them under the field name', async () => {
    const ref = React.createRef<HTMLTextAreaElement>();
    await render(
      <form aria-label='Setup'>
        <Field.Root
          required
          invalid
        >
          <Field.Label>Certificate</Field.Label>
          <Textarea
            ref={ref}
            name='certificate'
            rows={6}
          />
          <Field.Description>Include both delimiters.</Field.Description>
        </Field.Root>
      </form>,
    );
    const control = query.textbox('Certificate');
    expect(ref.current).toBe(control);
    expect(control).toHaveAttribute('rows', '6');
    expect(control).toHaveAccessibleDescription('Include both delimiters.');
    expect(control).toBeRequired();
    expect(control).toHaveAttribute('aria-invalid', 'true');
    await type('first', control);
    await press.Enter();
    await type('second');
    expect(formValue(query.form('Setup'), 'certificate')).toBe('first\nsecond');
  });

  it('keeps a focusable disabled field readable without allowing edits', async () => {
    await render(
      <Field.Root
        disabled
        focusableWhenDisabled
      >
        <Field.Label>Notes</Field.Label>
        <Textarea defaultValue='Saved' />
      </Field.Root>,
    );
    const control = query.textbox('Notes');
    await press.Tab();
    expect(control).toHaveFocus();
    expect(control).toHaveAttribute('aria-disabled', 'true');
    await type('edit');
    expect(control).toHaveValue('Saved');
  });
});
