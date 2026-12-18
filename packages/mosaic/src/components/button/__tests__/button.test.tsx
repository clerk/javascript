import * as stylex from '@stylexjs/stylex';
import { screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, press, query, render } from '../../../__tests__/testing';
import { Button } from '../button';
import { ButtonContext } from '../button.context';

const atoms = stylex.create({
  spaced: { marginTop: '8px' },
});

describe('Mosaic Button', () => {
  it('renders a button with its children', async () => {
    await render(<Button>Hi</Button>);
    expect(query.button('Hi')).toBeInTheDocument();
  });

  it('applies default variants when none are passed', async () => {
    await render(<Button>Hi</Button>);
    const button = query.button();
    expect(button).toHaveClass('cl-button');
    expect(button).toHaveAttribute('data-color', 'primary');
    expect(button).toHaveAttribute('data-variant', 'filled');
    expect(button).toHaveAttribute('data-size', 'md');
    expect(button).toHaveAttribute('data-shape', 'default');
    expect(button).toHaveAttribute('type', 'button');
  });

  it('gives the text label a class consumers can target', async () => {
    await render(<Button>Save</Button>);
    expect(query.text('Save')).toHaveClass('cl-button-label');
  });

  it('omits the boolean modifiers when they are off', async () => {
    await render(<Button>Hi</Button>);
    const button = query.button();
    expect(button).not.toHaveAttribute('data-full-width');
    expect(button).not.toHaveAttribute('data-disabled');
    expect(button).toBeEnabled();
  });

  // The touch target is an overlay with no attribute of its own, so these compare the atoms
  // the element ends up with rather than a reflected variant.
  it('drops the touch-target atoms when the prop is off', async () => {
    const { rerender } = await render(<Button>Hi</Button>);
    const on = query.button().className.split(' ');
    await rerender(<Button touchTarget={false}>Hi</Button>);
    const off = query.button().className.split(' ');
    expect(off.length).toBeLessThan(on.length);
    expect(off.every(atom => on.includes(atom))).toBe(true);
  });

  it('leaves the touch target off a link, which is text rather than a control', async () => {
    const { rerender } = await render(<Button variant='link'>Hi</Button>);
    const on = query.button().className;
    await rerender(
      <Button
        variant='link'
        touchTarget={false}
      >
        Hi
      </Button>,
    );
    expect(query.button().className).toBe(on);
  });

  it('keeps the touch-target prop off the element', async () => {
    await render(<Button touchTarget={false}>Hi</Button>);
    expect(query.button()).not.toHaveAttribute('touchtarget');
  });

  it('wires variant props and xstyle atoms through to the element', async () => {
    await render(
      <Button
        color='negative'
        variant='outline'
        size='sm'
        shape='circle'
        fullWidth
        xstyle={atoms.spaced}
      >
        Hi
      </Button>,
    );
    const button = query.button();
    expect(button).toHaveAttribute('data-color', 'negative');
    expect(button).toHaveAttribute('data-variant', 'outline');
    expect(button).toHaveAttribute('data-size', 'sm');
    expect(button).toHaveAttribute('data-shape', 'circle');
    expect(button).toHaveAttribute('data-full-width', '');
    expect(button).toHaveClass('cl-button', stylex.props(atoms.spaced).className ?? '');
  });

  it.each(['primary', 'neutral', 'negative'] as const)('reflects the %s color', async color => {
    await render(<Button color={color}>Hi</Button>);
    expect(query.button()).toHaveAttribute('data-color', color);
  });

  it.each(['filled', 'outline', 'ghost', 'link'] as const)('reflects the %s variant', async variant => {
    await render(<Button variant={variant}>Hi</Button>);
    expect(query.button()).toHaveAttribute('data-variant', variant);
  });

  it.each(['xs', 'sm', 'md', 'lg'] as const)('reflects the %s size', async size => {
    await render(<Button size={size}>Hi</Button>);
    expect(query.button()).toHaveAttribute('data-size', size);
  });

  it.each(['default', 'square', 'circle'] as const)('reflects the %s shape', async shape => {
    await render(<Button shape={shape}>Hi</Button>);
    expect(query.button()).toHaveAttribute('data-shape', shape);
  });

  it('gives a text child its own box to truncate against', async () => {
    await render(<Button>Hi</Button>);
    const label = query.button().firstElementChild;
    expect(label?.tagName).toBe('SPAN');
    expect(label).toHaveTextContent('Hi');
  });

  it('keeps a run of adjacent text in one box so the gap stays out of the sentence', async () => {
    await render(<Button>Delete {'Alice'}</Button>);
    const button = query.button();
    expect(button.children).toHaveLength(1);
    expect(button.firstElementChild?.tagName).toBe('SPAN');
    expect(button).toHaveAccessibleName('Delete Alice');
  });

  it('splits the label runs around an element child', async () => {
    await render(
      <Button>
        Delete
        <svg data-testid='icon' />
        {'Alice'}
      </Button>,
    );
    const button = query.button();
    expect(button.children).toHaveLength(3);
    expect(button.children[0]).toHaveTextContent('Delete');
    expect(button.children[1]).toBe(screen.getByTestId('icon'));
    expect(button.children[2]).toHaveTextContent('Alice');
  });

  it('leaves element children as direct children so the gap still applies', async () => {
    await render(
      <Button>
        <svg data-testid='icon' />
        Hi
      </Button>,
    );
    const button = query.button();
    expect(button.children).toHaveLength(2);
    expect(button.firstElementChild).toBe(screen.getByTestId('icon'));
    expect(button.lastElementChild?.tagName).toBe('SPAN');
    expect(button).toHaveAccessibleName('Hi');
  });

  it('boxes a numeric child the same as text', async () => {
    await render(<Button>{3}</Button>);
    const button = query.button();
    expect(button.children).toHaveLength(1);
    expect(button.firstElementChild?.tagName).toBe('SPAN');
    expect(button).toHaveAccessibleName('3');
  });

  it('opens no label box for children that render nothing', async () => {
    await render(
      <Button aria-label='Close'>
        {null}
        <svg data-testid='icon' />
        {false}
      </Button>,
    );
    const button = query.button();
    expect(button.children).toHaveLength(1);
    expect(button.firstElementChild).toBe(screen.getByTestId('icon'));
  });

  it('calls onClick when pressed', async () => {
    const onClick = vi.fn();
    await render(<Button onClick={onClick}>Hi</Button>);
    await click(query.button());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not call onClick while disabled', async () => {
    const onClick = vi.fn();
    await render(
      <Button
        disabled
        onClick={onClick}
      >
        Hi
      </Button>,
    );
    await click(query.button());
    expect(onClick).not.toHaveBeenCalled();
  });

  it('lets its own disabled win over ButtonContext', async () => {
    await render(
      <ButtonContext.Provider value={{ disabled: true }}>
        <Button>Inherited</Button>
        <Button disabled={false}>Own</Button>
      </ButtonContext.Provider>,
    );
    expect(query.button('Inherited')).toBeDisabled();
    expect(query.button('Own')).toBeEnabled();
  });

  it('reflects disabled as both the native attribute and data-disabled', async () => {
    await render(<Button disabled>Hi</Button>);
    const button = query.button();
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('data-disabled', '');
  });

  describe('focusableWhenDisabled', () => {
    it('marks the button aria-disabled instead of disabled', async () => {
      await render(
        <Button
          disabled
          focusableWhenDisabled
        >
          Hi
        </Button>,
      );
      const button = query.button();
      expect(button).not.toBeDisabled();
      expect(button).toHaveAttribute('aria-disabled', 'true');
      // The styles gate every interactive state on `data-disabled`, so it has to be
      // reflected identically whether or not the native attribute is present.
      expect(button).toHaveAttribute('data-disabled', '');
    });

    it('stays reachable by keyboard', async () => {
      await render(
        <Button
          disabled
          focusableWhenDisabled
        >
          Hi
        </Button>,
      );
      await press.Tab();
      expect(query.button()).toHaveFocus();
    });

    it('does not call onClick while disabled', async () => {
      const onClick = vi.fn();
      await render(
        <Button
          disabled
          focusableWhenDisabled
          onClick={onClick}
        >
          Hi
        </Button>,
      );
      await click(query.button());
      expect(onClick).not.toHaveBeenCalled();
    });

    it('still dims and blocks the cursor', async () => {
      const { rerender } = await render(<Button disabled>Hi</Button>);
      const nativelyDisabled = query.button().className;
      await rerender(
        <Button
          disabled
          focusableWhenDisabled
        >
          Hi
        </Button>,
      );
      expect(query.button().className).toBe(nativelyDisabled);
    });
  });

  it('forwards arbitrary button props and the ref', async () => {
    const ref = React.createRef<HTMLButtonElement>();
    await render(
      <Button
        ref={ref}
        type='submit'
        aria-label='Submit'
      >
        Hi
      </Button>,
    );
    const button = query.button();
    expect(ref.current).toBe(button);
    expect(button).toHaveAttribute('type', 'submit');
    expect(button).toHaveAttribute('aria-label', 'Submit');
  });
});
