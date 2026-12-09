import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { axe } from '../../test-utils/axe';
import { Otp, type OtpProps } from '../index';

afterEach(() => cleanup());

type HarnessProps = Partial<Omit<OtpProps, 'children'>>;

function Harness({ maxLength = 4, ...props }: HarnessProps) {
  return (
    <Otp.Root
      maxLength={maxLength}
      data-testid='root'
      {...props}
    >
      <Otp.Input aria-label='Verification code' />
      <Slots />
    </Otp.Root>
  );
}

function Slots() {
  const { slots } = Otp.useOtp();
  return slots.map(slot => (
    <Otp.Slot
      key={slot.index}
      index={slot.index}
      data-testid='slot'
    />
  ));
}

function input(): HTMLInputElement {
  const element = screen.getByRole('textbox', { name: 'Verification code' });
  if (!(element instanceof HTMLInputElement)) {
    throw new Error('The code field is not an input');
  }
  return element;
}

function slots(): HTMLElement[] {
  return screen.queryAllByTestId('slot');
}

describe('Otp', () => {
  it('renders one labelled textbox and a hidden slot per character', () => {
    render(<Harness />);
    expect(input()).toHaveAttribute('autocomplete', 'one-time-code');
    expect(input()).toHaveAttribute('maxlength', '4');
    expect(slots()).toHaveLength(4);
    slots().forEach(slot => expect(slot).toHaveAttribute('aria-hidden', 'true'));
  });

  it('shows the default value in the slots and marks the root', () => {
    render(<Harness defaultValue='12' />);
    expect(slots().map(slot => slot.textContent)).toEqual(['1', '2', '', '']);
    expect(slots()[0]).toHaveAttribute('data-filled');
    expect(slots()[2]).not.toHaveAttribute('data-filled');
    expect(screen.getByTestId('root')).not.toHaveAttribute('data-complete');
    expect(screen.getByTestId('root')).not.toHaveAttribute('data-empty');
  });

  it('marks a full code complete', () => {
    render(<Harness defaultValue='1234' />);
    expect(screen.getByTestId('root')).toHaveAttribute('data-complete');
  });

  it('renders the owner’s value when controlled', () => {
    const { rerender } = render(<Harness value='12' />);
    rerender(<Harness value='123' />);
    expect(slots().map(slot => slot.textContent)).toEqual(['1', '2', '3', '']);
    expect(input().value).toBe('123');
  });

  it('drops characters the pattern does not accept from the value', () => {
    render(<Harness defaultValue='1a2b' />);
    expect(input().value).toBe('12');
  });

  it('masks filled slots and the input', () => {
    render(
      <Harness
        defaultValue='12'
        mask
      />,
    );
    expect(slots()[0]).toHaveTextContent('•');
    expect(screen.getByLabelText('Verification code')).toHaveAttribute('type', 'password');
  });

  it('submits the code under its name', () => {
    render(
      <form data-testid='form'>
        <Harness
          name='code'
          defaultValue='1234'
        />
      </form>,
    );
    const form = screen.getByTestId('form');
    if (!(form instanceof HTMLFormElement)) {
      throw new Error('Not a form');
    }
    expect(new FormData(form).get('code')).toBe('1234');
  });

  it('disables the input and leaves it out of the form when disabled', () => {
    render(
      <Harness
        name='code'
        disabled
      />,
    );
    expect(input()).toBeDisabled();
    expect(input()).not.toHaveAttribute('name');
    expect(screen.getByTestId('root')).toHaveAttribute('data-disabled');
  });

  it('forwards refs to the root, input and slots', () => {
    const root = createRef<HTMLDivElement>();
    const field = createRef<HTMLInputElement>();
    const slot = createRef<HTMLDivElement>();
    render(
      <Otp.Root
        ref={root}
        maxLength={2}
      >
        <Otp.Input
          ref={field}
          aria-label='Verification code'
        />
        <Otp.Slot
          ref={slot}
          index={0}
        />
      </Otp.Root>,
    );
    expect(root.current).toBeInstanceOf(HTMLDivElement);
    expect(field.current).toBe(input());
    expect(slot.current).toBeInstanceOf(HTMLDivElement);
  });

  it('renders a slot through the render prop', () => {
    render(
      <Otp.Root maxLength={1}>
        <Otp.Input aria-label='Verification code' />
        <Otp.Slot
          index={0}
          render={<span data-testid='custom' />}
        />
      </Otp.Root>,
    );
    expect(screen.getByTestId('custom').tagName).toBe('SPAN');
  });

  it('throws when a part is used outside the root', () => {
    expect(() => render(<Otp.Input />)).toThrow('Otp compound components must be used within <Otp.Root>');
  });

  it('has no axe violations at rest', async () => {
    const { container } = render(<Harness defaultValue='12' />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no axe violations while typing', async () => {
    const { container } = render(<Harness />);
    await userEvent.type(input(), '12');
    expect(input()).toHaveFocus();
    expect(input()).toHaveValue('12');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no axe violations when disabled', async () => {
    const { container } = render(
      <Harness
        defaultValue='12'
        disabled
      />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
