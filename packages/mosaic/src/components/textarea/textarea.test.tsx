import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { Field } from '../field';
import { Textarea } from './textarea';

describe('Textarea', () => {
  it('accepts multiple lines and submits them under the field name', async () => {
    const user = userEvent.setup();
    const ref = React.createRef<HTMLTextAreaElement>();
    render(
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
    const control = screen.getByRole('textbox', { name: 'Certificate' });
    expect(ref.current).toBe(control);
    expect(control).toHaveAttribute('rows', '6');
    expect(control).toHaveAccessibleDescription('Include both delimiters.');
    expect(control).toBeRequired();
    expect(control).toHaveAttribute('aria-invalid', 'true');
    await user.type(control, 'first{Enter}second');
    expect(new FormData(screen.getByRole<HTMLFormElement>('form')).get('certificate')).toBe('first\nsecond');
  });

  it('keeps a focusable disabled field readable without allowing edits', async () => {
    const user = userEvent.setup();
    render(
      <Field.Root
        disabled
        focusableWhenDisabled
      >
        <Field.Label>Notes</Field.Label>
        <Textarea defaultValue='Saved' />
      </Field.Root>,
    );
    const control = screen.getByRole('textbox', { name: 'Notes' });
    await user.tab();
    expect(control).toHaveFocus();
    expect(control).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('edit');
    expect(control).toHaveValue('Saved');
  });
});
