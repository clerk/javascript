import { cleanup, screen } from '@testing-library/react';
import { createRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, expectAccessible, paste, press, query, render, type } from '../../__tests__/testing';
import { DirectionProvider } from '../direction-provider';
import { Otp } from './index';

afterEach(() => cleanup());

/** A default composition driving the slots off the live slot list. */
function Harness(props: Partial<React.ComponentProps<typeof Otp.Root>> & { length?: number } = {}) {
  const { length = 4, children, ...rootProps } = props;
  return (
    <Otp.Root
      length={length}
      data-testid='otp-root'
      {...rootProps}
    >
      <Slots />
    </Otp.Root>
  );
}

function Slots() {
  const { slots } = Otp.useOtp();
  return (
    <>
      {slots.map(slot => (
        <Otp.Input
          key={slot.index}
          index={slot.index}
          data-testid='otp-input'
        />
      ))}
    </>
  );
}

function inputs() {
  return Array.from(document.querySelectorAll<HTMLInputElement>('[data-testid="otp-input"]'));
}

describe('Otp', () => {
  describe('slot attributes', () => {
    it('renders the root and one input per slot', async () => {
      await render(<Harness length={4} />);
      expect(document.querySelector('[data-testid="otp-root"]')).toBeInTheDocument();
      expect(inputs()).toHaveLength(4);
    });

    it('marks the root empty until a character is entered, then complete when full', async () => {
      await render(<Harness length={2} />);
      const root = document.querySelector('[data-testid="otp-root"]');
      expect(root).toHaveAttribute('data-empty', '');

      await type('1', inputs()[0]);
      expect(root).not.toHaveAttribute('data-empty');
      expect(root).not.toHaveAttribute('data-complete');

      await type('2', inputs()[1]);
      expect(root).toHaveAttribute('data-complete', '');
    });

    it('marks a filled input and the active input', async () => {
      await render(
        <Harness
          length={3}
          defaultValue='1'
        />,
      );
      expect(inputs()[0]).toHaveAttribute('data-filled', '');
      expect(inputs()[1]).not.toHaveAttribute('data-filled');

      await click(inputs()[1]);
      expect(inputs()[1]).toHaveAttribute('data-active', '');
    });
  });

  describe('typing', () => {
    it('fills slots left to right and advances focus', async () => {
      await render(<Harness length={4} />);

      await click(inputs()[0]);
      await type('12');

      expect(inputs()[0]).toHaveValue('1');
      expect(inputs()[1]).toHaveValue('2');
      expect(inputs()[2]).toHaveFocus();
    });

    it('reports each change through onValueChange', async () => {
      const onValueChange = vi.fn();
      await render(
        <Harness
          length={4}
          onValueChange={onValueChange}
        />,
      );

      await click(inputs()[0]);
      await type('12');

      expect(onValueChange).toHaveBeenLastCalledWith('12');
    });

    it('rejects characters outside the pattern', async () => {
      const onValueChange = vi.fn();
      await render(
        <Harness
          length={4}
          pattern='numeric'
          onValueChange={onValueChange}
        />,
      );

      await click(inputs()[0]);
      await press('a');

      expect(inputs()[0]).toHaveValue('');
      expect(onValueChange).not.toHaveBeenCalled();
    });
  });

  describe('keyboard navigation', () => {
    it('deletes the current character on Backspace and moves back when empty', async () => {
      await render(
        <Harness
          length={4}
          defaultValue='12'
        />,
      );

      await click(inputs()[2]);
      await press.Backspace(); // slot 2 empty -> removes slot 1, focus slot 1
      expect(inputs()[1]).toHaveValue('');
      expect(inputs()[0]).toHaveValue('1');
      expect(inputs()[1]).toHaveFocus();

      await press.Backspace(); // slot 1 empty -> removes slot 0, focus slot 0
      expect(inputs()[0]).toHaveValue('');
      expect(inputs()[0]).toHaveFocus();
    });

    it('moves focus with arrow keys', async () => {
      await render(
        <Harness
          length={4}
          defaultValue='1234'
        />,
      );

      await click(inputs()[0]);
      await press.ArrowRight();
      expect(inputs()[1]).toHaveFocus();

      await press.ArrowLeft();
      expect(inputs()[0]).toHaveFocus();

      await press.End();
      expect(inputs()[3]).toHaveFocus();

      await press.Home();
      expect(inputs()[0]).toHaveFocus();
    });

    it('does not let focus skip past the first empty slot', async () => {
      await render(
        <Harness
          length={4}
          defaultValue='12'
        />,
      );

      // Clicking an empty slot beyond the first empty one snaps to slot 2.
      await click(inputs()[3]);
      expect(inputs()[2]).toHaveFocus();

      // Arrowing right from the first empty slot stays put.
      await press.ArrowRight();
      expect(inputs()[2]).toHaveFocus();
    });

    it('treats ArrowUp/ArrowDown as first / last-entered slot', async () => {
      await render(
        <Harness
          length={4}
          defaultValue='12'
        />,
      );

      await click(inputs()[0]);
      await press.ArrowDown(); // last-entered = first empty slot (index 2)
      expect(inputs()[2]).toHaveFocus();

      await press.ArrowUp(); // first slot
      expect(inputs()[0]).toHaveFocus();
    });

    it('jumps to the boundaries with Ctrl/Cmd + arrow keys', async () => {
      await render(
        <Harness
          length={4}
          defaultValue='123'
        />,
      );

      await click(inputs()[0]);
      await press.ArrowRight({ ctrlKey: true }); // last-entered (index 3)
      expect(inputs()[3]).toHaveFocus();

      await press.ArrowLeft({ ctrlKey: true }); // first
      expect(inputs()[0]).toHaveFocus();
    });

    it('clears the whole value with Ctrl/Cmd + Backspace', async () => {
      await render(
        <Harness
          length={4}
          defaultValue='1234'
        />,
      );

      await click(inputs()[2]);
      await press.Backspace({ ctrlKey: true });

      expect(inputs().map(i => i.value)).toEqual(['', '', '', '']);
      expect(inputs()[0]).toHaveFocus();
    });

    it('swaps ArrowLeft/ArrowRight in RTL', async () => {
      await render(
        <DirectionProvider direction='rtl'>
          <Harness
            length={4}
            defaultValue='1234'
          />
        </DirectionProvider>,
      );

      await click(inputs()[1]);
      await press.ArrowLeft(); // rtl: next slot
      expect(inputs()[2]).toHaveFocus();

      await press.ArrowRight(); // rtl: previous slot
      expect(inputs()[1]).toHaveFocus();
    });

    it('swaps Ctrl/Cmd + arrows in RTL', async () => {
      await render(
        <DirectionProvider direction='rtl'>
          <Harness
            length={4}
            defaultValue='123'
          />
        </DirectionProvider>,
      );

      await click(inputs()[1]);
      await press.ArrowLeft({ ctrlKey: true }); // rtl: last-entered (index 3)
      expect(inputs()[3]).toHaveFocus();

      await press.ArrowRight({ ctrlKey: true }); // rtl: first
      expect(inputs()[0]).toHaveFocus();
    });
  });

  describe('clicking', () => {
    it('focuses the first input when the field is empty', async () => {
      await render(<Harness length={4} />);

      await click(inputs()[2]);
      expect(inputs()[0]).toHaveFocus();
    });

    it('focuses the clicked slot when the field is filled', async () => {
      await render(
        <Harness
          length={4}
          defaultValue='1234'
        />,
      );

      await click(inputs()[2]);
      expect(inputs()[2]).toHaveFocus();
    });
  });

  describe('re-typing the same character', () => {
    it('advances focus even though the value is unchanged', async () => {
      await render(
        <Harness
          length={4}
          defaultValue='12'
        />,
      );

      await click(inputs()[0]); // selects the "1"
      await press('1'); // same character
      expect(inputs()[1]).toHaveFocus();
    });
  });

  describe('paste', () => {
    it('distributes a pasted code across the slots', async () => {
      const onComplete = vi.fn();
      await render(
        <Harness
          length={4}
          onComplete={onComplete}
        />,
      );

      await click(inputs()[0]);
      await paste('1234');

      expect(inputs().map(i => i.value)).toEqual(['1', '2', '3', '4']);
      expect(onComplete).toHaveBeenCalledWith('1234');
    });

    it('strips disallowed characters from a paste', async () => {
      await render(
        <Harness
          length={4}
          pattern='numeric'
        />,
      );

      await click(inputs()[0]);
      await paste('1-2-3-4');

      expect(inputs().map(i => i.value)).toEqual(['1', '2', '3', '4']);
    });
  });

  describe('onComplete', () => {
    it('fires once when the final character is typed', async () => {
      const onComplete = vi.fn();
      await render(
        <Harness
          length={2}
          onComplete={onComplete}
        />,
      );

      await click(inputs()[0]);
      await press('1');
      expect(onComplete).not.toHaveBeenCalled();

      await press('2');
      expect(onComplete).toHaveBeenCalledExactlyOnceWith('12');
    });
  });

  describe('controlled', () => {
    it('reflects an externally controlled value', async () => {
      function Controlled() {
        const [value, setValue] = useState('');
        return (
          <Otp.Root
            length={4}
            value={value}
            onValueChange={setValue}
          >
            <Slots />
          </Otp.Root>
        );
      }
      await render(<Controlled />);

      await click(inputs()[0]);
      await type('99');
      expect(inputs()[0]).toHaveValue('9');
      expect(inputs()[1]).toHaveValue('9');
    });
  });

  describe('disabled', () => {
    it('disables every input and ignores typing', async () => {
      const onValueChange = vi.fn();
      await render(
        <Harness
          length={4}
          disabled
          onValueChange={onValueChange}
        />,
      );

      for (const input of inputs()) {
        expect(input).toBeDisabled();
      }
      expect(document.querySelector('[data-testid="otp-root"]')).toHaveAttribute('data-disabled', '');

      await type('1', inputs()[0]);
      expect(onValueChange).not.toHaveBeenCalled();
    });
  });

  describe('form integration', () => {
    it('submits the value through a hidden named input', async () => {
      await render(
        <Harness
          length={4}
          name='code'
          defaultValue='1234'
        />,
      );
      const hidden = document.querySelector<HTMLInputElement>('input[aria-hidden="true"]');
      expect(hidden).toHaveAttribute('name', 'code');
      expect(hidden).toHaveValue('1234');
    });

    it('omits the hidden input when no name is given', async () => {
      await render(<Harness length={4} />);
      expect(document.querySelector('input[aria-hidden="true"]')).not.toBeInTheDocument();
    });
  });

  describe('useOtp', () => {
    it('exposes slots and a clear action', async () => {
      function WithClear() {
        const { clear, complete } = Otp.useOtp();
        return (
          <>
            <Slots />
            <button
              type='button'
              onClick={clear}
            >
              Clear
            </button>
            {complete ? <span>done</span> : null}
          </>
        );
      }
      await render(
        <Otp.Root
          length={2}
          defaultValue='12'
        >
          <WithClear />
        </Otp.Root>,
      );
      expect(query.text('done')).toBeInTheDocument();

      await click(query.button('Clear'));
      expect(inputs().map(i => i.value)).toEqual(['', '']);
      expect(query.text.maybe('done')).toBeNull();
    });

    it('throws when used outside <Otp.Root>', async () => {
      function Orphan() {
        Otp.useOtp();
        return null;
      }
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await expect(render(<Orphan />)).rejects.toThrow(/within <Otp.Root>/);
    });
  });

  describe('render prop', () => {
    it('lets a slot render a custom element', async () => {
      await render(
        <Otp.Root length={1}>
          <Otp.Input
            index={0}
            render={props => (
              <input
                {...props}
                data-testid='custom'
              />
            )}
          />
        </Otp.Root>,
      );
      const custom = screen.getByTestId('custom');
      expect(custom).toBeInTheDocument();
    });
  });

  describe('ref forwarding', () => {
    it('populates a consumer ref with the underlying input element', async () => {
      const ref = { current: null as HTMLInputElement | null };
      await render(
        <Otp.Root length={1}>
          <Otp.Input
            index={0}
            ref={ref}
            data-testid='otp-input'
          />
        </Otp.Root>,
      );
      expect(ref.current).toBe(inputs()[0]);
    });
  });

  describe('form validation', () => {
    it('marks every slot required so a partial code fails validation', async () => {
      await render(
        <Harness
          required
          name='code'
          defaultValue='12'
        />,
      );
      expect(inputs().every(input => input.required)).toBe(true);
      expect(inputs()[2].checkValidity()).toBe(false);
      expect(inputs()[0].checkValidity()).toBe(true);
    });

    it('does not require slots by default', async () => {
      await render(<Harness />);
      expect(inputs().some(input => input.required)).toBe(false);
    });

    it('disables the hidden input so a disabled field submits nothing', async () => {
      await render(
        <Harness
          disabled
          name='code'
          defaultValue='1234'
        />,
      );
      const hidden = document.querySelector<HTMLInputElement>('input[name="code"]');
      expect(hidden).toBeDisabled();

      const form = document.createElement('form');
      form.append(hidden as Node);
      expect(Array.from(new FormData(form).keys())).toEqual([]);
    });

    it('submits the hidden input when enabled', async () => {
      await render(
        <Harness
          name='code'
          defaultValue='1234'
        />,
      );
      const hidden = document.querySelector<HTMLInputElement>('input[name="code"]');
      expect(hidden).not.toBeDisabled();

      const form = document.createElement('form');
      form.append(hidden as Node);
      expect(new FormData(form).get('code')).toBe('1234');
    });
  });

  describe('labelling', () => {
    it('puts the root id on the first slot and derives the rest from it', async () => {
      await render(<Harness id='code' />);
      expect(inputs().map(input => input.id)).toEqual(['code', 'code-2', 'code-3', 'code-4']);
      expect(document.querySelector('[data-testid="otp-root"]')).not.toHaveAttribute('id');
    });

    it('generates slot ids when no id is given', async () => {
      await render(<Harness />);
      expect(inputs().every(input => input.id !== '')).toBe(true);
      expect(new Set(inputs().map(input => input.id)).size).toBe(4);
    });

    it('names the first slot after a native label targeting it', async () => {
      await render(
        <>
          <label htmlFor='code'>Verification code</label>
          <Harness id='code' />
        </>,
      );
      expect(inputs()[0]).not.toHaveAttribute('aria-label');
      expect(query.labeled('Verification code')).toBe(inputs()[0]);
    });

    it('passes the root aria-labelledby down to the first slot', async () => {
      await render(
        <>
          <span id='code-label'>Verification code</span>
          <Harness aria-labelledby='code-label' />
        </>,
      );
      expect(inputs()[0]).toHaveAttribute('aria-labelledby', 'code-label');
      expect(inputs()[0]).not.toHaveAttribute('aria-label');
    });

    it('passes the root aria-label down to the first slot', async () => {
      await render(<Harness aria-label='Verification code' />);
      expect(inputs()[0]).toHaveAttribute('aria-label', 'Verification code');
    });

    it('labels the remaining slots positionally', async () => {
      await render(<Harness aria-label='Verification code' />);
      expect(
        inputs()
          .slice(1)
          .map(input => input.getAttribute('aria-label')),
      ).toEqual(['Character 2 of 4', 'Character 3 of 4', 'Character 4 of 4']);
    });
  });

  describe('accessibility', () => {
    it('has no axe violations', async () => {
      const { container } = await render(
        <Otp.Root
          length={4}
          aria-label='One-time code'
        >
          <Slots />
        </Otp.Root>,
      );
      await expectAccessible(container);
    });
  });

  it('forwards a ref to the root', async () => {
    const ref = createRef<HTMLDivElement>();
    await render(
      <Otp.Root
        length={4}
        ref={ref}
      >
        <Slots />
      </Otp.Root>,
    );
    expect(ref.current).toBe(query.group());
  });
});
