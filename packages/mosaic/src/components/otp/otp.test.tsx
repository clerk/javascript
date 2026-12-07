import * as stylex from '@stylexjs/stylex';
import { screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, paste, press, query, render, type } from '../../__tests__/testing';
import { Field } from '../field';
import { Otp } from './otp';

const slots = () => query.textbox.all();

const atoms = stylex.create({
  spaced: { marginTop: '8px' },
});

describe('Mosaic Otp', () => {
  it('renders one slot per character and applies the default status', async () => {
    await render(
      <Otp
        length={6}
        aria-label='Verification code'
      />,
    );

    const group = query.group('Verification code');
    expect(group).toHaveClass('cl-otp');
    expect(group).toHaveAttribute('data-status', 'neutral');

    expect(slots()).toHaveLength(6);
    for (const slot of slots()) {
      expect(slot).toHaveClass('cl-otp-slot');
    }
  });

  it('marks every slot invalid when aria-invalid is passed directly', async () => {
    await render(
      <Otp
        aria-invalid
        length={3}
        aria-label='Code'
      />,
    );

    expect(query.group('Code')).toHaveAttribute('data-status', 'error');
    for (const slot of slots()) {
      expect(slot).toHaveAttribute('aria-invalid', 'true');
    }
  });

  it('defaults to six slots', async () => {
    await render(<Otp aria-label='Verification code' />);

    expect(slots()).toHaveLength(6);
  });

  it('marks every slot invalid when the status is error', async () => {
    await render(
      <Otp
        length={3}
        status='error'
        aria-label='Code'
      />,
    );
    expect(query.group('Code')).toHaveAttribute('data-status', 'error');
    for (const slot of slots()) {
      expect(slot).toHaveAttribute('data-status', 'error');
      expect(slot).toHaveAttribute('aria-invalid', 'true');
    }
  });

  it('reflects the success status without marking slots invalid', async () => {
    await render(
      <Otp
        length={3}
        status='success'
        aria-label='Code'
      />,
    );
    expect(query.group('Code')).toHaveAttribute('data-status', 'success');
    for (const slot of slots()) {
      expect(slot).toHaveAttribute('data-status', 'success');
      expect(slot).not.toHaveAttribute('aria-invalid');
    }
  });

  it('reflects and forwards the disabled state', async () => {
    await render(
      <Otp
        length={3}
        disabled
        aria-label='Code'
      />,
    );
    expect(query.group('Code')).toHaveAttribute('data-disabled', '');
    for (const slot of slots()) {
      expect(slot).toBeDisabled();
      expect(slot).toHaveAttribute('data-disabled', '');
    }
  });

  it('advances focus as characters are typed and reports completion', async () => {
    const onComplete = vi.fn();
    await render(
      <Otp
        length={3}
        onComplete={onComplete}
        aria-label='Code'
      />,
    );

    await click(slots()[0]);
    await type('123');

    expect(slots().map(slot => (slot as HTMLInputElement).value)).toEqual(['1', '2', '3']);
    expect(onComplete).toHaveBeenCalledWith('123');
  });

  it('takes disabled and invalid from an enclosing Field', async () => {
    await render(
      <Field.Root
        disabled
        invalid
      >
        <Otp
          length={3}
          aria-label='Code'
        />
      </Field.Root>,
    );
    const group = query.group('Code');
    expect(group).toHaveAttribute('data-status', 'error');
    expect(group).toHaveAttribute('data-disabled', '');
    expect(slots()[0]).toBeDisabled();
  });

  it('associates the Field label and messages with the group', async () => {
    await render(
      <Field.Root>
        <Field.Label>Verification code</Field.Label>
        <Otp length={3} />
        <Field.Description>Check your email.</Field.Description>
      </Field.Root>,
    );
    const group = query.group('Verification code');
    expect(group).toHaveAccessibleDescription('Check your email.');
  });

  it('points the Field label at the first slot so clicking it focuses the code', async () => {
    await render(
      <Field.Root>
        <Field.Label>Verification code</Field.Label>
        <Otp length={3} />
      </Field.Root>,
    );

    const label = query.text('Verification code');
    const first = slots()[0];
    expect(first.id).not.toBe('');
    expect(label).toHaveAttribute('for', first.id);
    expect(first).toHaveAccessibleName('Verification code');
    expect(slots()[1]).toHaveAccessibleName('Character 2 of 3');

    await click(label);
    expect(first).toHaveFocus();
  });

  it('takes required from an enclosing Field and enforces it on every slot', async () => {
    await render(
      <Field.Root required>
        <Field.Label>Verification code</Field.Label>
        <Otp
          length={3}
          name='code'
        />
      </Field.Root>,
    );

    expect(slots().every(slot => (slot as HTMLInputElement).required)).toBe(true);
  });

  it('does not submit the value when an enclosing Field is disabled', async () => {
    await render(
      <Field.Root disabled>
        <Otp
          length={3}
          name='code'
          defaultValue='123'
          aria-label='Code'
        />
      </Field.Root>,
    );

    expect(document.querySelector('input[name="code"]')).toBeDisabled();
  });

  it('submits the combined value under the given name', async () => {
    await render(
      <Otp
        length={3}
        name='code'
        defaultValue='123'
        aria-label='Code'
      />,
    );
    expect(document.querySelector('input[name="code"]')).toHaveValue('123');
  });

  it('forwards its ref to the first slot', async () => {
    const ref = React.createRef<HTMLInputElement>();

    await render(
      <Otp
        ref={ref}
        length={3}
        aria-label='Code'
      />,
    );

    expect(ref.current).toBe(slots()[0]);
  });

  it('merges xstyle atoms after the root atoms', async () => {
    await render(
      <Otp
        xstyle={atoms.spaced}
        aria-label='Verification code'
      />,
    );

    const group = query.group('Verification code');
    expect(group).toHaveClass('cl-otp', stylex.props(atoms.spaced).className ?? '');
  });

  describe('groupSize', () => {
    it('puts a dash between groups that screen readers skip', async () => {
      await render(
        <Otp
          length={8}
          groupSize={4}
          aria-label='Device code'
        />,
      );

      const dash = query.text('-');
      expect(dash).toHaveAttribute('aria-hidden', 'true');
      expect(slots()[3].compareDocumentPosition(dash) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(slots()[4].compareDocumentPosition(dash) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    });

    it('ends with a shorter group when the length does not divide evenly', async () => {
      await render(
        <Otp
          length={7}
          groupSize={3}
          aria-label='Code'
        />,
      );

      expect(screen.getAllByText('-')).toHaveLength(2);
    });

    it('types and pastes across the dash as one code', async () => {
      const onValueChange = vi.fn();
      await render(
        <Otp
          length={8}
          groupSize={4}
          pattern='alpha'
          onValueChange={onValueChange}
          aria-label='Device code'
        />,
      );

      await click(slots()[0]);
      await type('BCDFG');
      expect(slots()[4]).toHaveValue('G');
      expect(slots()[5]).toHaveFocus();

      await press.Backspace();
      await press.Backspace();
      expect(slots()[3]).toHaveFocus();

      await click(slots()[0]);
      await paste('BCDF-GHJK');
      expect(onValueChange).toHaveBeenLastCalledWith('BCDFGHJK');
    });
  });
});
