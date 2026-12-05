import * as stylex from '@stylexjs/stylex';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { DirectionProvider } from '../../../primitives/direction-provider';
import { Field } from '../../field';
import { Otp } from '../otp';

const slots = () => screen.getAllByRole('textbox');

const atoms = stylex.create({
  spaced: { marginTop: '8px' },
});

describe('Mosaic Otp', () => {
  it('renders one slot per character and applies the default status', () => {
    render(
      <Otp
        length={6}
        aria-label='Verification code'
      />,
    );

    const group = screen.getByRole('group', { name: 'Verification code' });
    expect(group).toHaveClass('cl-otp');
    expect(group).toHaveAttribute('data-status', 'neutral');

    expect(slots()).toHaveLength(6);
    for (const slot of slots()) {
      expect(slot).toHaveClass('cl-otp-slot');
    }
  });

  it('marks every slot invalid when aria-invalid is passed directly', () => {
    render(
      <Otp
        aria-invalid
        length={3}
        aria-label='Code'
      />,
    );

    expect(screen.getByRole('group', { name: 'Code' })).toHaveAttribute('data-status', 'error');
    for (const slot of slots()) {
      expect(slot).toHaveAttribute('aria-invalid', 'true');
    }
  });

  it('defaults to six slots', () => {
    render(<Otp aria-label='Verification code' />);

    expect(slots()).toHaveLength(6);
  });

  it('marks every slot invalid when the status is error', () => {
    render(
      <Otp
        length={3}
        status='error'
        aria-label='Code'
      />,
    );
    expect(screen.getByRole('group', { name: 'Code' })).toHaveAttribute('data-status', 'error');
    for (const slot of slots()) {
      expect(slot).toHaveAttribute('data-status', 'error');
      expect(slot).toHaveAttribute('aria-invalid', 'true');
    }
  });

  it('reflects the success status without marking slots invalid', () => {
    render(
      <Otp
        length={3}
        status='success'
        aria-label='Code'
      />,
    );
    expect(screen.getByRole('group', { name: 'Code' })).toHaveAttribute('data-status', 'success');
    for (const slot of slots()) {
      expect(slot).toHaveAttribute('data-status', 'success');
      expect(slot).not.toHaveAttribute('aria-invalid');
    }
  });

  it('reflects and forwards the disabled state', () => {
    render(
      <Otp
        length={3}
        disabled
        aria-label='Code'
      />,
    );
    expect(screen.getByRole('group', { name: 'Code' })).toHaveAttribute('data-disabled', '');
    for (const slot of slots()) {
      expect(slot).toBeDisabled();
      expect(slot).toHaveAttribute('data-disabled', '');
    }
  });

  it('advances focus as characters are typed and reports completion', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(
      <Otp
        length={3}
        onComplete={onComplete}
        aria-label='Code'
      />,
    );

    await user.click(slots()[0]);
    await user.keyboard('123');

    expect(slots().map(slot => (slot as HTMLInputElement).value)).toEqual(['1', '2', '3']);
    expect(onComplete).toHaveBeenCalledWith('123');
  });

  it('takes disabled and invalid from an enclosing Field', () => {
    render(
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
    const group = screen.getByRole('group', { name: 'Code' });
    expect(group).toHaveAttribute('data-status', 'error');
    expect(group).toHaveAttribute('data-disabled', '');
    expect(slots()[0]).toBeDisabled();
  });

  it('associates the Field label and messages with the group', () => {
    render(
      <Field.Root>
        <Field.Label>Verification code</Field.Label>
        <Otp length={3} />
        <Field.Description>Check your email.</Field.Description>
      </Field.Root>,
    );
    const group = screen.getByRole('group', { name: 'Verification code' });
    expect(group).toHaveAccessibleDescription('Check your email.');
  });

  it('points the Field label at the first slot so clicking it focuses the code', async () => {
    render(
      <Field.Root>
        <Field.Label>Verification code</Field.Label>
        <Otp length={3} />
      </Field.Root>,
    );

    const label = screen.getByText('Verification code');
    const first = slots()[0];
    expect(first.id).not.toBe('');
    expect(label).toHaveAttribute('for', first.id);
    expect(first).toHaveAccessibleName('Verification code');
    expect(slots()[1]).toHaveAccessibleName('Character 2 of 3');

    await userEvent.click(label);
    expect(first).toHaveFocus();
  });

  it('takes required from an enclosing Field and enforces it on every slot', () => {
    render(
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

  it('does not submit the value when an enclosing Field is disabled', () => {
    render(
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

  it('submits the combined value under the given name', () => {
    render(
      <Otp
        length={3}
        name='code'
        defaultValue='123'
        aria-label='Code'
      />,
    );
    expect(document.querySelector('input[name="code"]')).toHaveValue('123');
  });

  it('forwards its ref to the first slot', () => {
    const ref = React.createRef<HTMLInputElement>();

    render(
      <Otp
        ref={ref}
        length={3}
        aria-label='Code'
      />,
    );

    expect(ref.current).toBe(slots()[0]);
  });

  it('merges xstyle atoms after the root atoms', () => {
    render(
      <Otp
        xstyle={atoms.spaced}
        aria-label='Verification code'
      />,
    );

    const group = screen.getByRole('group', { name: 'Verification code' });
    expect(group).toHaveClass('cl-otp', stylex.props(atoms.spaced).className ?? '');
  });

  describe('groupSize', () => {
    it('puts a dash between groups that screen readers skip', () => {
      render(
        <Otp
          length={8}
          groupSize={4}
          aria-label='Device code'
        />,
      );

      const dash = screen.getByText('-');
      expect(dash).toHaveAttribute('aria-hidden', 'true');
      expect(slots()[3].compareDocumentPosition(dash) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(slots()[4].compareDocumentPosition(dash) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    });

    it('ends with a shorter group when the length does not divide evenly', () => {
      render(
        <Otp
          length={7}
          groupSize={3}
          aria-label='Code'
        />,
      );

      expect(screen.getAllByText('-')).toHaveLength(2);
    });

    it('types and pastes across the dash as one code', async () => {
      const user = userEvent.setup();
      const onValueChange = vi.fn();
      render(
        <Otp
          length={8}
          groupSize={4}
          pattern='alpha'
          onValueChange={onValueChange}
          aria-label='Device code'
        />,
      );

      await user.click(slots()[0]);
      await user.keyboard('BCDFG');
      expect(slots()[4]).toHaveValue('G');
      expect(slots()[5]).toHaveFocus();

      await user.keyboard('{Backspace}{Backspace}');
      expect(slots()[3]).toHaveFocus();

      await user.click(slots()[0]);
      await user.paste('BCDF-GHJK');
      expect(onValueChange).toHaveBeenLastCalledWith('BCDFGHJK');
    });
  });

  it('marks the group as rejected when it enters the error state, and not when it mounts in error', () => {
    const { rerender } = render(
      <Otp
        length={3}
        status='error'
        aria-label='Code'
      />,
    );
    const group = screen.getByRole('group', { name: 'Code' });
    expect(group).not.toHaveAttribute('data-rejected');

    rerender(
      <Otp
        length={3}
        status='neutral'
        aria-label='Code'
      />,
    );
    rerender(
      <Otp
        length={3}
        status='error'
        aria-label='Code'
      />,
    );
    expect(group).toHaveAttribute('data-rejected');

    rerender(
      <Otp
        length={3}
        status='neutral'
        aria-label='Code'
      />,
    );
    expect(group).not.toHaveAttribute('data-rejected');
  });

  it('dims only once a check outlasts the spin delay, so a quick check never flashes', () => {
    vi.useFakeTimers();
    render(
      <Field.Root
        disabled
        focusableWhenDisabled
      >
        <Otp
          length={3}
          aria-label='Code'
        />
      </Field.Root>,
    );
    const ring = () => document.querySelector('.cl-otp > [aria-hidden]');

    act(() => slots()[0].focus());
    expect(screen.getByRole('group', { name: 'Code' })).toHaveAttribute('data-pending');
    expect(ring()).toHaveAttribute('data-visible');

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(ring()).not.toHaveAttribute('data-visible');
    vi.useRealTimers();
  });
});

describe('Otp focus ring glide', () => {
  function setup(defaultValue = '') {
    render(
      <>
        <button type='button'>Before</button>
        <Otp
          length={4}
          aria-label='Code'
          defaultValue={defaultValue}
        />
      </>,
    );
    const ring = screen.getByRole('group', { name: 'Code' }).querySelector(':scope > [aria-hidden]');
    if (!(ring instanceof HTMLElement)) {
      throw new Error('ring not rendered');
    }
    return { user: userEvent.setup(), ring };
  }

  it.each([
    ['a character is typed', '1'],
    ['Backspace is pressed', '{Backspace}'],
    ['an arrow key is pressed', '{ArrowRight}'],
  ])('glides when %s', async (_, keys) => {
    const { user, ring } = setup('12');
    await user.click(slots()[1]);
    await user.keyboard(keys);
    expect(ring).toHaveAttribute('data-glide');
  });

  it('glides when typing the character a clicked slot already holds', async () => {
    const { user, ring } = setup('1234');
    await user.click(slots()[1]);
    let glidingWhenFocusMoved = false;
    slots()[2].addEventListener('focus', () => {
      glidingWhenFocusMoved = ring.hasAttribute('data-glide');
    });
    await user.keyboard('2');
    expect(slots()[2]).toHaveFocus();
    expect(glidingWhenFocusMoved).toBe(true);
  });

  it('snaps on a click after typing', async () => {
    const { user, ring } = setup();
    await user.click(slots()[0]);
    await user.keyboard('12');
    await user.click(slots()[0]);
    expect(ring).not.toHaveAttribute('data-glide');
  });

  it('snaps on a paste after typing', async () => {
    const { user, ring } = setup();
    await user.click(slots()[0]);
    await user.keyboard('1');
    await user.paste('23');
    expect(ring).not.toHaveAttribute('data-glide');
  });

  it('snaps when focus leaves and comes back with Tab after typing', async () => {
    const { user, ring } = setup();
    await user.click(slots()[0]);
    await user.keyboard('12');
    await user.click(screen.getByRole('button', { name: 'Before' }));
    expect(ring).not.toHaveAttribute('data-glide');
    await user.tab();
    expect(slots()[2]).toHaveFocus();
    expect(ring).not.toHaveAttribute('data-glide');
  });
});

describe('Otp on a right-to-left page', () => {
  it('keeps the code left to right', () => {
    render(
      <DirectionProvider direction='rtl'>
        <Otp
          length={4}
          aria-label='Code'
        />
      </DirectionProvider>,
    );
    expect(screen.getByRole('group', { name: 'Code' })).toHaveAttribute('dir', 'ltr');
  });

  it('moves to the next slot with ArrowRight and back with ArrowLeft', async () => {
    const user = userEvent.setup();
    render(
      <DirectionProvider direction='rtl'>
        <Otp
          length={4}
          aria-label='Code'
          defaultValue='12'
        />
      </DirectionProvider>,
    );
    await user.click(slots()[0]);
    await user.keyboard('{ArrowRight}');
    expect(slots()[1]).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(slots()[0]).toHaveFocus();
  });
});
