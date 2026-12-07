import * as stylex from '@stylexjs/stylex';
import { screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, render } from '../../__tests__/testing';
import { Checkbox } from './checkbox';
import { CheckboxContext } from './checkbox.context';
import { styles } from './checkbox.styles';

const atoms = stylex.create({
  spaced: { marginTop: '8px' },
});

describe('Mosaic Checkbox', () => {
  it('renders a native checkbox wrapped in the slot element', async () => {
    await render(<Checkbox aria-label='Select row' />);
    const input = query.checkbox('Select row');
    expect(input).toHaveClass('cl-checkbox-input');
    expect(input.parentElement).toHaveClass('cl-checkbox');
  });

  it('toggles and reports changes', async () => {
    const onChange = vi.fn();
    await render(
      <Checkbox
        aria-label='Select row'
        onChange={onChange}
      />,
    );
    const input = query.checkbox();
    await click(input);
    expect(input).toBeChecked();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('supports a controlled checked state', async () => {
    await render(
      <Checkbox
        aria-label='Select row'
        checked
        onChange={() => {}}
      />,
    );
    expect(query.checkbox()).toBeChecked();
  });

  it('applies the indeterminate state through the DOM property', async () => {
    const { rerender } = await render(
      <Checkbox
        aria-label='Select all'
        indeterminate
      />,
    );
    const input = screen.getByRole<HTMLInputElement>('checkbox');
    expect(input.indeterminate).toBe(true);

    await rerender(<Checkbox aria-label='Select all' />);
    expect(input.indeterminate).toBe(false);
  });

  it('reflects the size axis on the slot element', async () => {
    await render(<Checkbox aria-label='Select row' />);
    expect(query.checkbox().parentElement).toHaveAttribute('data-size', 'md');
  });

  it('disables the input', async () => {
    await render(
      <Checkbox
        aria-label='Select row'
        disabled
      />,
    );
    expect(query.checkbox()).toBeDisabled();
  });

  it('merges xstyle atoms onto the slot element', async () => {
    await render(
      <Checkbox
        aria-label='Select row'
        xstyle={atoms.spaced}
      />,
    );
    expect(query.checkbox().parentElement).toHaveClass('cl-checkbox', stylex.props(atoms.spaced).className ?? '');
  });

  it('widens the hit target on the input for coarse pointers', async () => {
    await render(<Checkbox aria-label='Select row' />);
    expect(query.checkbox()).toHaveClass(stylex.props(styles.hitTarget).className ?? '');
  });

  it('forwards the ref and arbitrary input props to the input', async () => {
    const ref = React.createRef<HTMLInputElement>();
    await render(
      <Checkbox
        ref={ref}
        aria-label='Select row'
        name='rows'
        value='1'
      />,
    );
    const input = query.checkbox();
    expect(ref.current).toBe(input);
    expect(input).toHaveAttribute('name', 'rows');
    expect(input).toHaveAttribute('value', '1');
  });

  it('takes defaults from CheckboxContext, with its own props winning', async () => {
    await render(
      <CheckboxContext.Provider value={{ checked: true, disabled: true, size: 'sm' }}>
        <Checkbox
          aria-label='Defaults'
          readOnly
        />
        <Checkbox
          aria-label='Overrides'
          checked={false}
          disabled={false}
          size='md'
          readOnly
        />
      </CheckboxContext.Provider>,
    );
    const defaults = query.checkbox('Defaults');
    expect(defaults).toBeChecked();
    expect(defaults).toBeDisabled();
    expect(defaults.parentElement).toHaveAttribute('data-size', 'sm');
    const overrides = query.checkbox('Overrides');
    expect(overrides).not.toBeChecked();
    expect(overrides).toBeEnabled();
    expect(overrides.parentElement).toHaveAttribute('data-size', 'md');
  });
});
