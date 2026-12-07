import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, render } from '../../__tests__/testing';
import { Form } from './index';

describe('Form', () => {
  it('submits with an empty required field instead of stopping on native validation', async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    await render(
      <Form onSubmit={onSubmit}>
        <input
          aria-label='Email'
          type='email'
          required
        />
        <button type='submit'>Continue</button>
      </Form>,
    );

    await click(query.button('Continue'));

    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('forwards its props and ref to the form element', async () => {
    const ref = React.createRef<HTMLFormElement>();
    await render(
      <Form
        ref={ref}
        id='email-form'
        aria-label='Add email'
      />,
    );

    expect(query.form('Add email')).toBe(ref.current);
    expect(ref.current).toHaveAttribute('id', 'email-form');
  });
});
