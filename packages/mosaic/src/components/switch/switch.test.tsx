import * as stylex from '@stylexjs/stylex';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, press, query, render } from '../../__tests__/testing';
import { Field } from '../field';
import { Switch } from './switch';
import { styles } from './switch.styles';

const atoms = stylex.create({
  spaced: { marginTop: '8px' },
});

describe('Mosaic Switch', () => {
  it('renders a native checkbox with the switch role wrapped in the slot element', async () => {
    await render(<Switch aria-label='Notifications' />);
    const input = query.switch('Notifications');
    expect(input).toHaveAttribute('type', 'checkbox');
    expect(input).toHaveClass('cl-switch-input');
    expect(input.parentElement).toHaveClass('cl-switch');
  });

  it('toggles on click and reports changes', async () => {
    const onChange = vi.fn();
    await render(
      <Switch
        aria-label='Notifications'
        onChange={onChange}
      />,
    );
    const input = query.switch();
    await click(input);
    expect(input).toBeChecked();
    await click(input);
    expect(input).not.toBeChecked();
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('toggles with the space key', async () => {
    await render(<Switch aria-label='Notifications' />);
    const input = query.switch();
    input.focus();
    await press.Space();
    expect(input).toBeChecked();
  });

  it('starts on with defaultChecked', async () => {
    await render(
      <Switch
        aria-label='Notifications'
        defaultChecked
      />,
    );
    expect(query.switch()).toBeChecked();
  });

  it('follows a controlled checked state', async () => {
    const onChange = vi.fn();
    const { rerender } = await render(
      <Switch
        aria-label='Notifications'
        checked={false}
        onChange={onChange}
      />,
    );
    const input = query.switch();
    await click(input);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(input).not.toBeChecked();

    await rerender(
      <Switch
        aria-label='Notifications'
        checked
        onChange={onChange}
      />,
    );
    expect(input).toBeChecked();
  });

  it('reflects the size axis on the slot element', async () => {
    await render(
      <Switch
        aria-label='Notifications'
        size='sm'
      />,
    );
    expect(query.switch().parentElement).toHaveAttribute('data-size', 'sm');
  });

  it('defaults to the md size', async () => {
    await render(<Switch aria-label='Notifications' />);
    expect(query.switch().parentElement).toHaveAttribute('data-size', 'md');
  });

  it('disables the input and does not toggle', async () => {
    const onChange = vi.fn();
    await render(
      <Switch
        aria-label='Notifications'
        disabled
        onChange={onChange}
      />,
    );
    const input = query.switch();
    expect(input).toBeDisabled();
    expect(input.parentElement).toHaveAttribute('data-disabled');
    await click(input);
    expect(input).not.toBeChecked();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('merges xstyle atoms onto the slot element', async () => {
    await render(
      <Switch
        aria-label='Notifications'
        xstyle={atoms.spaced}
      />,
    );
    expect(query.switch().parentElement).toHaveClass('cl-switch', stylex.props(atoms.spaced).className ?? '');
  });

  it('widens the hit target on the input for coarse pointers', async () => {
    await render(<Switch aria-label='Notifications' />);
    expect(query.switch()).toHaveClass(stylex.props(styles.hitTarget).className ?? '');
  });

  it('forwards the ref and arbitrary input props to the input', async () => {
    const ref = React.createRef<HTMLInputElement>();
    await render(
      <Switch
        ref={ref}
        aria-label='Notifications'
        name='notifications'
        value='on'
      />,
    );
    const input = query.switch();
    expect(ref.current).toBe(input);
    expect(input).toHaveAttribute('name', 'notifications');
    expect(input).toHaveAttribute('value', 'on');
  });

  it('takes its label, description and state from a Field', async () => {
    await render(
      <Field.Root
        orientation='horizontal'
        required
        invalid
      >
        <Switch />
        <Field.Content>
          <Field.Label>Email notifications</Field.Label>
          <Field.Description>Get an email when someone signs in.</Field.Description>
        </Field.Content>
      </Field.Root>,
    );

    const input = query.switch('Email notifications');
    expect(input).toHaveAttribute('aria-describedby', query.text('Get an email when someone signs in.').id);
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    await click(query.text('Email notifications'));
    expect(input).toBeChecked();
  });

  it('is disabled by a disabled Field', async () => {
    await render(
      <Field.Root disabled>
        <Switch />
        <Field.Label>Email notifications</Field.Label>
      </Field.Root>,
    );
    expect(query.switch()).toBeDisabled();
  });
});
