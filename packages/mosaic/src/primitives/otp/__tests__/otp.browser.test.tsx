import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { DirectionProvider } from '../../direction-provider';
import { Otp, type OtpProps } from '../index';

afterEach(() => {
  cleanup();
  document.querySelectorAll('[data-lastpass-icon-root]').forEach(badge => badge.remove());
});

type HarnessProps = Partial<Omit<OtpProps, 'children'>>;

function Harness({ maxLength = 6, ...props }: HarnessProps) {
  return (
    <Otp.Root
      maxLength={maxLength}
      data-testid='root'
      style={{ display: 'flex', gap: 8, width: 'fit-content' }}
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
      className='slot'
      style={{ width: 40, height: 40, display: 'grid', placeItems: 'center' }}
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
  return Array.from(document.querySelectorAll<HTMLElement>('.slot'));
}

function shown(): string {
  return slots()
    .map(slot => slot.textContent)
    .join('');
}

function focusCode() {
  act(() => input().focus());
}

async function type(text: string) {
  await userEvent.keyboard(text);
}

async function pressSlot(index: number) {
  const slot = slots()[index];
  if (!slot) {
    throw new Error(`No slot ${index}`);
  }
  await userEvent.click(slot, { force: true });
}

function paste(text: string) {
  const data = new DataTransfer();
  data.setData('text/plain', text);
  act(() => {
    input().dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
}

function autofill(text: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setValue?.call(input(), text);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function caret(): [number | null, number | null] {
  return [input().selectionStart, input().selectionEnd];
}

describe('Otp', () => {
  describe('one field', () => {
    it('is a single textbox for assistive tech, with the slots hidden', () => {
      render(<Harness />);
      expect(screen.getAllByRole('textbox')).toHaveLength(1);
      expect(slots()).toHaveLength(6);
      slots().forEach(slot => expect(slot).toHaveAttribute('aria-hidden', 'true'));
    });

    it('asks for a one-time code, a numeric keyboard and the code length', () => {
      render(<Harness />);
      expect(input()).toHaveAttribute('autocomplete', 'one-time-code');
      expect(input()).toHaveAttribute('inputmode', 'numeric');
      expect(input()).toHaveAttribute('maxlength', '6');
    });

    it('covers every slot, so a password manager sees one field as wide as the code', () => {
      render(<Harness />);
      const root = screen.getByTestId('root').getBoundingClientRect();
      const field = input().getBoundingClientRect();
      expect(field.left).toBe(root.left);
      expect(field.width).toBe(root.width);
      expect(field.height).toBe(root.height);
    });
  });

  describe('typing', () => {
    it('fills the slots in order and reports each change', async () => {
      const onValueChange = vi.fn();
      render(<Harness onValueChange={onValueChange} />);
      focusCode();
      await type('123');
      await expect.poll(shown).toBe('123');
      expect(onValueChange).toHaveBeenLastCalledWith('123');
    });

    it('ignores characters the pattern does not accept', async () => {
      render(<Harness />);
      focusCode();
      await type('1a2 ');
      await expect.poll(shown).toBe('12');
      expect(input().value).toBe('12');
    });

    it('takes letters and digits for an alphanumeric code', async () => {
      render(
        <Harness
          maxLength={4}
          pattern='alphanumeric'
        />,
      );
      focusCode();
      await type('a1-B2');
      await expect.poll(shown).toBe('a1B2');
      expect(input()).toHaveAttribute('inputmode', 'text');
    });

    it('fills a whole code typed with no waits', async () => {
      render(<Harness />);
      focusCode();
      await type('987654');
      await expect.poll(shown).toBe('987654');
    });

    it('turns full-width digits from an input method into digits', async () => {
      render(<Harness />);
      focusCode();
      act(() => {
        // eslint-disable-next-line typescript/no-deprecated -- An input method commits text through `insertText`; this is the closest a test gets to one.
        document.execCommand('insertText', false, '１２３');
      });
      await expect.poll(shown).toBe('123');
    });

    it('retypes the last character once the code is full', async () => {
      render(<Harness maxLength={4} />);
      focusCode();
      await type('123456');
      await expect.poll(shown).toBe('1236');
    });
  });

  describe('deleting', () => {
    it('deletes the last character on Backspace', async () => {
      render(<Harness />);
      focusCode();
      await type('1234');
      await type('{Backspace}');
      await expect.poll(shown).toBe('123');
    });

    it('keeps the other characters in their slots when a middle one is corrected', async () => {
      render(<Harness />);
      focusCode();
      await type('123456');
      await pressSlot(2);
      await type('{Backspace}');
      await expect.poll(shown).toBe('12456');
      await type('9');
      await expect.poll(shown).toBe('129456');
    });

    it('deletes the selected character on Delete and keeps the caret there', async () => {
      render(<Harness />);
      focusCode();
      await type('1234');
      await pressSlot(1);
      await type('{Delete}');
      await expect.poll(shown).toBe('134');
      await type('2');
      await expect.poll(shown).toBe('1234');
    });

    it('clears the whole code on Ctrl or Cmd + Backspace', async () => {
      render(<Harness />);
      focusCode();
      await type('1234');
      await type('{Control>}{Backspace}{/Control}');
      await expect.poll(shown).toBe('');
      await type('{Meta>}{Backspace}{/Meta}');
      await type('56');
      await expect.poll(shown).toBe('56');
    });
  });

  describe('keyboard navigation', () => {
    it('goes back a slot on ArrowLeft, and typing replaces that character', async () => {
      render(<Harness />);
      focusCode();
      await type('1234');
      await type('{ArrowLeft}');
      await type('9');
      await expect.poll(shown).toBe('1239');
    });

    it('moves a slot at a time with the arrows', async () => {
      render(<Harness />);
      focusCode();
      await type('1234');
      await type('{ArrowLeft}{ArrowLeft}{ArrowLeft}');
      expect(caret()).toEqual([1, 2]);
      await type('{ArrowRight}');
      expect(caret()).toEqual([2, 3]);
    });

    it('goes to the first character on Home and ArrowUp, and after the code on End and ArrowDown', async () => {
      render(<Harness />);
      focusCode();
      await type('123');
      await type('{Home}');
      expect(caret()).toEqual([0, 1]);
      await type('{End}');
      expect(caret()).toEqual([3, 3]);
      await type('{ArrowUp}');
      expect(caret()).toEqual([0, 1]);
      await type('{ArrowDown}');
      expect(caret()).toEqual([3, 3]);
    });

    it('jumps to the ends with Ctrl or Cmd + arrows', async () => {
      render(<Harness />);
      focusCode();
      await type('123');
      await type('{Control>}{ArrowLeft}{/Control}');
      expect(caret()).toEqual([0, 1]);
      await type('{Meta>}{ArrowRight}{/Meta}');
      expect(caret()).toEqual([3, 3]);
    });

    it('swaps the arrows right to left', async () => {
      render(
        <DirectionProvider direction='rtl'>
          <div dir='rtl'>
            <Harness />
          </div>
        </DirectionProvider>,
      );
      focusCode();
      await type('1234');
      await type('{ArrowRight}');
      expect(caret()).toEqual([3, 4]);
      await type('{ArrowLeft}');
      expect(caret()).toEqual([4, 4]);
      await type('{Control>}{ArrowRight}{/Control}');
      expect(caret()).toEqual([0, 1]);
    });
  });

  describe('pressing a slot', () => {
    it('selects a filled slot, so typing retypes it', async () => {
      render(<Harness />);
      focusCode();
      await type('123456');
      await pressSlot(2);
      await type('9');
      await expect.poll(shown).toBe('129456');
    });

    it('goes to the empty slot after the code when a later slot is pressed', async () => {
      render(<Harness />);
      focusCode();
      await type('12');
      act(() => input().blur());
      await pressSlot(5);
      expect(document.activeElement).toBe(input());
      expect(caret()).toEqual([2, 2]);
    });

    it('moves on to the next slot when the same character is typed again', async () => {
      render(<Harness />);
      focusCode();
      await type('1234');
      await pressSlot(1);
      await type('2');
      await expect.poll(caret).toEqual([2, 3]);
      expect(shown()).toBe('1234');
    });
  });

  describe('slot state', () => {
    it('marks the slot where typing goes, draws a caret while it is empty, and clears on blur', async () => {
      render(<Harness />);
      focusCode();
      await type('12');
      await expect.poll(() => slots()[2]?.hasAttribute('data-active')).toBe(true);
      expect(slots()[2]).toHaveAttribute('data-fake-caret', '');
      expect(slots()[1]).not.toHaveAttribute('data-active');
      expect(slots()[0]).toHaveAttribute('data-filled', '');
      expect(slots()[2]).not.toHaveAttribute('data-filled');

      await type('{ArrowLeft}');
      await expect.poll(() => slots()[1]?.hasAttribute('data-active')).toBe(true);
      expect(slots()[1]).not.toHaveAttribute('data-fake-caret');

      act(() => input().blur());
      await expect.poll(() => document.querySelectorAll('.slot[data-active]').length).toBe(0);
    });

    it('marks the root empty, then complete when full', async () => {
      render(<Harness maxLength={2} />);
      const root = screen.getByTestId('root');
      expect(root).toHaveAttribute('data-empty', '');
      focusCode();
      await type('1');
      await expect.poll(() => root.hasAttribute('data-empty')).toBe(false);
      expect(root).not.toHaveAttribute('data-complete');
      await type('2');
      await expect.poll(() => root.hasAttribute('data-complete')).toBe(true);
    });
  });

  describe('paste', () => {
    it('fills every slot from a code with a dash', async () => {
      const onComplete = vi.fn();
      render(<Harness onComplete={onComplete} />);
      focusCode();
      paste('123-456');
      await expect.poll(shown).toBe('123456');
      expect(onComplete).toHaveBeenCalledWith('123456');
    });

    it('ignores text that is more than a code', async () => {
      render(<Harness />);
      focusCode();
      await type('12');
      paste('Your code is 123456');
      await expect.poll(shown).toBe('12');
    });

    it('inserts a partial code at the caret', async () => {
      render(<Harness />);
      focusCode();
      await type('12');
      paste('34');
      await expect.poll(shown).toBe('1234');
    });

    it('brings back the code before it on undo', async () => {
      render(<Harness />);
      focusCode();
      await type('12');
      paste('654321');
      await expect.poll(shown).toBe('654321');
      await type('{ControlOrMeta>}z{/ControlOrMeta}');
      await expect.poll(shown).toBe('12');
    });
  });

  describe('autofill', () => {
    it('fills every slot from a code a password manager writes', async () => {
      const onComplete = vi.fn();
      render(<Harness onComplete={onComplete} />);
      autofill('123456');
      await expect.poll(shown).toBe('123456');
      expect(onComplete).toHaveBeenCalledWith('123456');
    });

    it('cleans a filled code of spaces and dashes', async () => {
      render(<Harness />);
      autofill('123 456');
      await expect.poll(shown).toBe('123456');
    });

    it('pushes a password manager’s badge past the last slot', async () => {
      const badge = document.createElement('div');
      badge.setAttribute('data-lastpass-icon-root', '');
      document.body.append(badge);
      render(<Harness />);
      const root = screen.getByTestId('root').getBoundingClientRect();
      focusCode();
      await expect.poll(() => input().getBoundingClientRect().width).toBe(root.width + 48);
      expect(input().getBoundingClientRect().left).toBe(root.left);
    });

    it('keeps the widened input from overflowing a tight container', async () => {
      const badge = document.createElement('div');
      badge.setAttribute('data-lastpass-icon-root', '');
      document.body.append(badge);
      render(
        <div
          data-testid='container'
          style={{ overflow: 'hidden', width: 290 }}
        >
          <Harness />
        </div>,
      );
      const root = screen.getByTestId('root').getBoundingClientRect();
      focusCode();
      await expect.poll(() => input().getBoundingClientRect().width).toBe(root.width + 48);
      const container = screen.getByTestId('container');
      expect(container.scrollWidth).toBe(container.clientWidth);
    });
  });

  describe('onComplete', () => {
    it('fires once when the last character is typed', async () => {
      const onComplete = vi.fn();
      render(
        <Harness
          maxLength={4}
          onComplete={onComplete}
        />,
      );
      focusCode();
      await type('1234');
      await expect.poll(() => onComplete.mock.calls.length).toBe(1);
      expect(onComplete).toHaveBeenCalledWith('1234');
    });

    it('does not fire when one character of a full code is retyped', async () => {
      const onComplete = vi.fn();
      render(
        <Harness
          maxLength={4}
          defaultValue='1234'
          onComplete={onComplete}
        />,
      );
      await pressSlot(1);
      await type('9');
      await expect.poll(shown).toBe('1934');
      expect(onComplete).not.toHaveBeenCalled();
    });

    it('fires again when a full code is pasted over a full code, even the same one', async () => {
      const onComplete = vi.fn();
      render(
        <Harness
          maxLength={4}
          defaultValue='1234'
          onComplete={onComplete}
        />,
      );
      focusCode();
      paste('5678');
      await expect.poll(shown).toBe('5678');
      expect(onComplete).toHaveBeenLastCalledWith('5678');
      paste('5678');
      expect(onComplete).toHaveBeenCalledTimes(2);
    });

    it('does not fire when a controlled value is filled from outside', async () => {
      const onComplete = vi.fn();
      function Controlled() {
        const [code, setCode] = useState('');
        return (
          <>
            <button
              type='button'
              onClick={() => setCode('1234')}
            >
              Fill
            </button>
            <Harness
              maxLength={4}
              value={code}
              onValueChange={setCode}
              onComplete={onComplete}
            />
          </>
        );
      }
      render(<Controlled />);
      await userEvent.click(screen.getByRole('button', { name: 'Fill' }));
      await expect.poll(shown).toBe('1234');
      expect(input().value).toBe('1234');
      expect(onComplete).not.toHaveBeenCalled();
    });
  });

  describe('controlled', () => {
    it('shows the owner’s value and keeps the caret where a character was deleted', async () => {
      function Controlled() {
        const [code, setCode] = useState('');
        return (
          <Harness
            value={code}
            onValueChange={setCode}
          />
        );
      }
      render(<Controlled />);
      focusCode();
      await type('4829');
      await type('{ArrowLeft}{ArrowLeft}{Backspace}');
      await expect.poll(() => input().value).toBe('489');
      expect(caret()).toEqual([2, 2]);
      await type('7');
      await expect.poll(() => input().value).toBe('4879');
      expect(caret()).toEqual([3, 4]);
    });

    it('keeps the owner’s value when the owner refuses a change', async () => {
      render(
        <Harness
          value='12'
          onValueChange={() => {}}
        />,
      );
      focusCode();
      await type('3');
      await expect.poll(() => input().value).toBe('12');
      expect(shown()).toBe('12');
    });

    it('keeps a partial code the owner rewrites invalid', async () => {
      function Upper() {
        const [code, setCode] = useState('');
        return (
          <form>
            <Harness
              maxLength={4}
              pattern='letters'
              required
              value={code}
              onValueChange={next => setCode(next.toUpperCase())}
            />
          </form>
        );
      }
      render(<Upper />);
      focusCode();
      await type('abc');
      await expect.poll(() => input().value).toBe('ABC');
      expect(input().validity.valid).toBe(false);
    });
  });

  describe('forms', () => {
    function submitted(form: HTMLFormElement): string | null {
      const value = new FormData(form).get('code');
      return typeof value === 'string' ? value : null;
    }

    it('submits the code under its name', async () => {
      render(
        <form data-testid='form'>
          <Harness name='code' />
        </form>,
      );
      focusCode();
      await type('123456');
      await expect.poll(shown).toBe('123456');
      const form = screen.getByTestId('form');
      expect(form instanceof HTMLFormElement && submitted(form)).toBe('123456');
    });

    it('blocks a required partial code, and calls a typed one too short rather than the wrong format', async () => {
      render(
        <form>
          <Harness
            name='code'
            required
          />
        </form>,
      );
      focusCode();
      await type('1234');
      await expect.poll(shown).toBe('1234');
      expect(input().validity.tooShort).toBe(true);
      expect(input().validity.patternMismatch).toBe(false);
      await type('{Enter}');
      await type('56');
      await expect.poll(shown).toBe('123456');
      expect(input().validity.valid).toBe(true);
    });

    it('blocks a required partial default code', () => {
      render(
        <form>
          <Harness
            name='code'
            required
            defaultValue='12'
          />
        </form>,
      );
      expect(input().validity.valid).toBe(false);
    });

    it('lets a partial code submit when not required', async () => {
      render(
        <form>
          <Harness name='code' />
        </form>,
      );
      focusCode();
      await type('12');
      await expect.poll(shown).toBe('12');
      expect(input().validity.valid).toBe(true);
    });

    it('returns to the default code on a form reset', async () => {
      render(
        <form data-testid='form'>
          <Harness
            name='code'
            defaultValue='123'
          />
          <button type='reset'>Reset</button>
        </form>,
      );
      focusCode();
      await type('45');
      await expect.poll(shown).toBe('12345');
      await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
      await expect.poll(shown).toBe('123');
      expect(input().value).toBe('123');
    });
  });

  describe('disabled', () => {
    it('cannot be typed into or submitted', async () => {
      render(
        <form data-testid='form'>
          <Harness
            name='code'
            disabled
            defaultValue='12'
          />
        </form>,
      );
      expect(input()).toBeDisabled();
      await pressSlot(3);
      await type('34');
      expect(shown()).toBe('12');
      const form = screen.getByTestId('form');
      expect(form instanceof HTMLFormElement && new FormData(form).has('code')).toBe(false);
    });

    it('stays focusable but read-only and unsubmitted with focusableWhenDisabled', async () => {
      render(
        <form data-testid='form'>
          <Harness
            name='code'
            disabled
            focusableWhenDisabled
            defaultValue='12'
          />
        </form>,
      );
      expect(input().disabled).toBe(false);
      expect(input()).toHaveAttribute('aria-disabled', 'true');
      expect(input()).toHaveAttribute('readonly');
      focusCode();
      await type('34');
      paste('3456');
      autofill('123456');
      await expect.poll(shown).toBe('12');
      const form = screen.getByTestId('form');
      expect(form instanceof HTMLFormElement && new FormData(form).has('code')).toBe(false);
    });
  });

  describe('useOtp', () => {
    it('clears the code and focuses the field', async () => {
      function ClearButton() {
        const { clear } = Otp.useOtp();
        return (
          <button
            type='button'
            style={{ position: 'relative', zIndex: 1 }}
            onClick={clear}
          >
            Clear
          </button>
        );
      }
      render(
        <Otp.Root
          maxLength={4}
          defaultValue='1234'
        >
          <Otp.Input aria-label='Verification code' />
          <Slots />
          <ClearButton />
        </Otp.Root>,
      );
      await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
      await expect.poll(shown).toBe('');
      expect(document.activeElement).toBe(input());
      expect(caret()).toEqual([0, 0]);
    });

    it('focuses a slot by index', async () => {
      function FocusSecond() {
        const { focus } = Otp.useOtp();
        return (
          <button
            type='button'
            style={{ position: 'relative', zIndex: 1 }}
            onClick={() => focus(1)}
          >
            Second
          </button>
        );
      }
      render(
        <Otp.Root
          maxLength={4}
          defaultValue='1234'
        >
          <Otp.Input aria-label='Verification code' />
          <Slots />
          <FocusSecond />
        </Otp.Root>,
      );
      await userEvent.click(screen.getByRole('button', { name: 'Second' }));
      expect(document.activeElement).toBe(input());
      expect(caret()).toEqual([1, 2]);
    });
  });
});
