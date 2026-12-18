import { act, cleanup, screen } from '@testing-library/react';
import type {} from '@vitest/browser-playwright';
import { StrictMode, useState } from 'react';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { cdp, userEvent } from 'vitest/browser';

import { click, focus, nextFrame, paste, press, query, render, sleep, type } from '../../../__tests__/testing';
import { DirectionProvider } from '../../direction-provider';
import { Otp, type OtpProps } from '../index';

afterEach(() => cleanup());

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
      data-testid='slot'
      style={{ width: 40, height: 40, display: 'grid', placeItems: 'center' }}
    />
  ));
}

function input(): HTMLInputElement {
  const element = query.textbox('Verification code');
  if (!(element instanceof HTMLInputElement)) {
    throw new Error('The code field is not an input');
  }
  return element;
}

function slots(): HTMLElement[] {
  return screen.queryAllByTestId('slot');
}

function shown(): string {
  return slots()
    .map(slot => slot.textContent)
    .join('');
}

async function focusCode() {
  await focus(input());
}

async function pressSlot(index: number) {
  const slot = slots()[index];
  if (!slot) {
    throw new Error(`No slot ${index}`);
  }
  await userEvent.click(slot, { force: true });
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
    it('is a single textbox for assistive tech, with the slots hidden', async () => {
      await render(<Harness />);
      expect(query.textbox.all()).toHaveLength(1);
      expect(slots()).toHaveLength(6);
      slots().forEach(slot => expect(slot).toHaveAttribute('aria-hidden', 'true'));
    });

    it('asks for a one-time code, a numeric keyboard and the code length', async () => {
      await render(<Harness />);
      expect(input()).toHaveAttribute('autocomplete', 'one-time-code');
      expect(input()).toHaveAttribute('inputmode', 'numeric');
      expect(input()).toHaveAttribute('maxlength', '6');
    });

    it('keeps the typed text and caret hidden in forced-colors mode', async () => {
      await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
      onTestFinished(() => cdp().send('Emulation.setEmulatedMedia', { features: [] }));
      await render(<Harness defaultValue='12' />);
      const style = getComputedStyle(input());
      expect(style.color).toBe('rgba(0, 0, 0, 0)');
      expect(style.webkitTextFillColor).toBe('rgba(0, 0, 0, 0)');
      expect(style.caretColor).toBe('rgba(0, 0, 0, 0)');
    });
  });

  describe('typing', () => {
    it('fills the slots in order and reports each change', async () => {
      const onValueChange = vi.fn();
      await render(<Harness onValueChange={onValueChange} />);
      await focusCode();
      await type('123');
      await expect.poll(shown).toBe('123');
      expect(onValueChange).toHaveBeenLastCalledWith('123');
    });

    it('ignores characters the pattern does not accept', async () => {
      await render(<Harness />);
      await focusCode();
      await type('1a2 ');
      await expect.poll(shown).toBe('12');
      expect(input().value).toBe('12');
    });

    it('takes letters and digits for an alphanumeric code', async () => {
      await render(
        <Harness
          maxLength={4}
          pattern='alphanumeric'
        />,
      );
      await focusCode();
      await type('a1-B2');
      await expect.poll(shown).toBe('a1B2');
      expect(input()).toHaveAttribute('inputmode', 'text');
    });

    it('fills a whole code typed with no waits', async () => {
      await render(<Harness />);
      await focusCode();
      await type('987654');
      await expect.poll(shown).toBe('987654');
    });

    it('turns full-width digits from an input method into digits', async () => {
      await render(<Harness />);
      await focusCode();
      act(() => {
        // eslint-disable-next-line typescript/no-deprecated -- An input method commits text through `insertText`; this is the closest a test gets to one.
        document.execCommand('insertText', false, '１２３');
      });
      await expect.poll(shown).toBe('123');
    });

    it('retypes the last character once the code is full', async () => {
      await render(<Harness maxLength={4} />);
      await focusCode();
      await type('123456');
      await expect.poll(shown).toBe('1236');
    });
  });

  describe('deleting', () => {
    it('deletes the last character on Backspace', async () => {
      await render(<Harness />);
      await focusCode();
      await type('1234');
      await press.Backspace();
      await expect.poll(shown).toBe('123');
    });

    it('keeps the other characters in their slots when a middle one is corrected', async () => {
      await render(<Harness />);
      await focusCode();
      await type('123456');
      await pressSlot(2);
      await press.Backspace();
      await expect.poll(shown).toBe('12456');
      await type('9');
      await expect.poll(shown).toBe('129456');
    });

    it('deletes the selected character on Delete and keeps the caret there', async () => {
      await render(<Harness />);
      await focusCode();
      await userEvent.keyboard('1234');
      await pressSlot(1);
      await userEvent.keyboard('{Delete}');
      await expect.poll(shown).toBe('134');
      await userEvent.keyboard('2');
      await expect.poll(shown).toBe('1234');
    });

    it('clears the whole code on Ctrl or Cmd + Backspace', async () => {
      await render(<Harness />);
      await focusCode();
      await userEvent.keyboard('1234');
      await userEvent.keyboard('{Control>}{Backspace}{/Control}');
      await expect.poll(shown).toBe('');
      await userEvent.keyboard('{Meta>}{Backspace}{/Meta}');
      await userEvent.keyboard('56');
      await expect.poll(shown).toBe('56');
    });
  });

  describe('keyboard navigation', () => {
    it('goes back a slot on ArrowLeft, and typing replaces that character', async () => {
      await render(<Harness />);
      await focusCode();
      await type('1234');
      await press.ArrowLeft();
      await type('9');
      await expect.poll(shown).toBe('1239');
    });

    it('moves a slot at a time with the arrows', async () => {
      await render(<Harness />);
      await focusCode();
      await type('1234');
      await press.ArrowLeft();
      await press.ArrowLeft();
      await press.ArrowLeft();
      expect(caret()).toEqual([1, 2]);
      await press.ArrowRight();
      expect(caret()).toEqual([2, 3]);
    });

    it('goes to the first character on Home and ArrowUp, and after the code on End and ArrowDown', async () => {
      await render(<Harness />);
      await focusCode();
      await type('123');
      await press.Home();
      expect(caret()).toEqual([0, 1]);
      await press.End();
      expect(caret()).toEqual([3, 3]);
      await press.ArrowUp();
      expect(caret()).toEqual([0, 1]);
      await press.ArrowDown();
      expect(caret()).toEqual([3, 3]);
    });

    it('jumps to the ends with Ctrl or Cmd + arrows', async () => {
      await render(<Harness />);
      await focusCode();
      await type('123');
      await press.ArrowLeft({ ctrlKey: true });
      expect(caret()).toEqual([0, 1]);
      await press.ArrowRight({ metaKey: true });
      expect(caret()).toEqual([3, 3]);
    });

    it('swaps the arrows right to left', async () => {
      await render(
        <DirectionProvider direction='rtl'>
          <div dir='rtl'>
            <Harness />
          </div>
        </DirectionProvider>,
      );
      await focusCode();
      await type('1234');
      await press.ArrowRight();
      expect(caret()).toEqual([3, 4]);
      await press.ArrowLeft();
      expect(caret()).toEqual([4, 4]);
      await press.ArrowRight({ ctrlKey: true });
      expect(caret()).toEqual([0, 1]);
    });
  });

  describe('pressing a slot', () => {
    it('selects a filled slot, so typing retypes it', async () => {
      await render(<Harness />);
      await focusCode();
      await type('123456');
      await pressSlot(2);
      await type('9');
      await expect.poll(shown).toBe('129456');
    });

    it('goes to the empty slot after the code when a later slot is pressed', async () => {
      await render(<Harness />);
      await focusCode();
      await type('12');
      act(() => input().blur());
      await pressSlot(5);
      expect(document.activeElement).toBe(input());
      expect(caret()).toEqual([2, 2]);
    });

    it('moves on to the next slot when the same character is typed again', async () => {
      await render(<Harness />);
      await focusCode();
      await type('1234');
      await pressSlot(1);
      await type('2');
      await expect.poll(caret).toEqual([2, 3]);
      expect(shown()).toBe('1234');
    });
  });

  describe('slot state', () => {
    it('marks the slot where typing goes, draws a caret while it is empty, and clears on blur', async () => {
      await render(<Harness />);
      await focusCode();
      await type('12');
      await expect.poll(() => slots()[2]?.hasAttribute('data-active')).toBe(true);
      expect(slots()[2]).toHaveAttribute('data-fake-caret', '');
      expect(slots()[1]).not.toHaveAttribute('data-active');
      expect(slots()[0]).toHaveAttribute('data-filled', '');
      expect(slots()[2]).not.toHaveAttribute('data-filled');

      await press.ArrowLeft();
      await expect.poll(() => slots()[1]?.hasAttribute('data-active')).toBe(true);
      expect(slots()[1]).not.toHaveAttribute('data-fake-caret');

      act(() => input().blur());
      await expect.poll(() => slots().filter(slot => slot.hasAttribute('data-active')).length).toBe(0);
    });

    it('marks the root empty, then complete when full', async () => {
      await render(<Harness maxLength={2} />);
      const root = screen.getByTestId('root');
      expect(root).toHaveAttribute('data-empty', '');
      await focusCode();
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
      await render(<Harness onComplete={onComplete} />);
      await paste('123-456', input());
      await expect.poll(shown).toBe('123456');
      expect(onComplete).toHaveBeenCalledWith('123456');
    });

    it('ignores text that is more than a code', async () => {
      await render(<Harness />);
      await focusCode();
      await type('12');
      await paste('Your code is 123456');
      await expect.poll(shown).toBe('12');
    });

    it('inserts a partial code at the caret', async () => {
      await render(<Harness />);
      await focusCode();
      await type('12');
      await paste('34');
      await expect.poll(shown).toBe('1234');
    });

    it('brings back the code before it on undo', async () => {
      await render(<Harness />);
      await focusCode();
      await type('12');
      await paste('654321');
      await expect.poll(shown).toBe('654321');
      await userEvent.keyboard('{ControlOrMeta>}z{/ControlOrMeta}');
      await expect.poll(shown).toBe('12');
    });
  });

  describe('autofill', () => {
    it('fills every slot from a code a password manager writes', async () => {
      const onComplete = vi.fn();
      await render(<Harness onComplete={onComplete} />);
      autofill('123456');
      await expect.poll(shown).toBe('123456');
      expect(onComplete).toHaveBeenCalledWith('123456');
    });

    it('cleans a filled code of spaces and dashes', async () => {
      await render(<Harness />);
      autofill('123 456');
      await expect.poll(shown).toBe('123456');
    });
  });

  describe('password manager badge', () => {
    const badges: Record<string, () => HTMLElement> = {
      '1Password': () => document.createElement('com-1password-button'),
      LastPass: () => {
        const badge = document.createElement('div');
        badge.setAttribute('data-lastpass-icon-root', '');
        return badge;
      },
      Dashlane: () => {
        const badge = document.createElement('div');
        badge.setAttribute('data-dashlanecreated', 'true');
        return badge;
      },
      Bitwarden: () => {
        const badge = document.createElement('div');
        badge.style.setProperty('all', 'initial', 'important');
        badge.style.setProperty('position', 'fixed', 'important');
        badge.style.setProperty('display', 'block', 'important');
        badge.style.setProperty('z-index', '2147483647', 'important');
        return badge;
      },
    };

    it.each(Object.keys(badges))('widens the input past the last slot when %s adds its badge', async name => {
      await render(<Harness />);
      await focusCode();
      const badge = badges[name]?.();
      if (!badge) {
        throw new Error(`No badge for ${name}`);
      }
      onTestFinished(() => badge.remove());
      document.body.append(badge);
      await expect.poll(() => input().style.width).toBe('calc(100% + 48px)');
    });

    it('stops looking for a badge when focus leaves before the check starts', async () => {
      await render(<Harness />);
      act(() => {
        input().focus();
        input().blur();
      });
      await nextFrame();
      await nextFrame();
      const badge = badges.LastPass?.();
      if (!badge) {
        throw new Error('No LastPass badge');
      }
      onTestFinished(() => badge.remove());
      document.body.append(badge);
      await nextFrame();
      await nextFrame();
      expect(input().style.width).toBe('100%');
    });

    it('widens the input when the badge appears after the input focuses as it mounts', async () => {
      await render(
        <StrictMode>
          <Otp.Root maxLength={6}>
            <Otp.Input
              aria-label='Verification code'
              autoFocus
            />
            <Slots />
          </Otp.Root>
        </StrictMode>,
      );
      expect(input()).toHaveFocus();
      await nextFrame();
      await nextFrame();
      const badge = badges.Bitwarden?.();
      if (!badge) {
        throw new Error('No Bitwarden badge');
      }
      onTestFinished(() => badge.remove());
      document.body.append(badge);
      await expect.poll(() => input().style.width).toBe('calc(100% + 48px)');
    });

    it('keeps the input as wide as the slots without a badge', async () => {
      await render(<Harness />);
      await focusCode();
      await type('1');
      expect(input().style.width).toBe('100%');
    });
  });

  describe('onComplete', () => {
    it('fires once when the last character is typed', async () => {
      const onComplete = vi.fn();
      await render(
        <Harness
          maxLength={4}
          onComplete={onComplete}
        />,
      );
      await focusCode();
      await type('1234');
      await expect.poll(() => onComplete.mock.calls.length).toBe(1);
      expect(onComplete).toHaveBeenCalledWith('1234');
    });

    it('does not fire when one character of a full code is retyped', async () => {
      const onComplete = vi.fn();
      await render(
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
      await render(
        <Harness
          maxLength={4}
          defaultValue='1234'
          onComplete={onComplete}
        />,
      );
      await focusCode();
      await paste('5678');
      await expect.poll(shown).toBe('5678');
      expect(onComplete).toHaveBeenLastCalledWith('5678');
      await paste('5678');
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
      await render(<Controlled />);
      await click(query.button('Fill'));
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
      await render(<Controlled />);
      await focusCode();
      await type('4829');
      await press.ArrowLeft();
      await press.ArrowLeft();
      await press.Backspace();
      await expect.poll(() => input().value).toBe('489');
      expect(caret()).toEqual([2, 2]);
      await type('7');
      await expect.poll(() => input().value).toBe('4879');
      expect(caret()).toEqual([3, 4]);
    });

    it('keeps the owner’s value when the owner refuses a change', async () => {
      await render(
        <Harness
          value='12'
          onValueChange={() => {}}
        />,
      );
      await focusCode();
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
      await render(<Upper />);
      await focusCode();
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
      await render(
        <form data-testid='form'>
          <Harness name='code' />
        </form>,
      );
      await focusCode();
      await type('123456');
      await expect.poll(shown).toBe('123456');
      const form = screen.getByTestId('form');
      expect(form instanceof HTMLFormElement && submitted(form)).toBe('123456');
    });

    it('blocks a required partial code, and calls a typed one too short rather than the wrong format', async () => {
      await render(
        <form>
          <Harness
            name='code'
            required
          />
        </form>,
      );
      await focusCode();
      await userEvent.keyboard('1234');
      await expect.poll(shown).toBe('1234');
      expect(input().validity.tooShort).toBe(true);
      expect(input().validity.patternMismatch).toBe(false);
      await userEvent.keyboard('{Enter}');
      await userEvent.keyboard('56');
      await expect.poll(shown).toBe('123456');
      expect(input().validity.valid).toBe(true);
    });

    it('blocks a required partial default code', async () => {
      await render(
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
      await render(
        <form>
          <Harness name='code' />
        </form>,
      );
      await focusCode();
      await type('12');
      await expect.poll(shown).toBe('12');
      expect(input().validity.valid).toBe(true);
    });

    it('returns to the default code on a form reset', async () => {
      await render(
        <form data-testid='form'>
          <Harness
            name='code'
            defaultValue='123'
          />
          <button type='reset'>Reset</button>
        </form>,
      );
      await focusCode();
      await type('45');
      await expect.poll(shown).toBe('12345');
      await click(query.button('Reset'));
      await expect.poll(shown).toBe('123');
      expect(input().value).toBe('123');
    });

    it('does not call onComplete when a reset brings back a full default code', async () => {
      const onComplete = vi.fn();
      await render(
        <form>
          <Harness
            defaultValue='123456'
            onComplete={onComplete}
          />
          <button type='reset'>Reset</button>
        </form>,
      );
      await focusCode();
      await press.Backspace();
      await expect.poll(shown).toBe('12345');
      await click(query.button('Reset'));
      await expect.poll(shown).toBe('123456');
      await sleep();
      expect(onComplete).not.toHaveBeenCalled();
    });

    it('keeps the code when the form cancels its reset', async () => {
      const onValueChange = vi.fn();
      await render(
        <form onReset={event => event.preventDefault()}>
          <Harness
            defaultValue='123'
            onValueChange={onValueChange}
          />
          <button type='reset'>Reset</button>
        </form>,
      );
      await focusCode();
      await type('45');
      await expect.poll(shown).toBe('12345');
      onValueChange.mockClear();
      await click(query.button('Reset'));
      await sleep();
      expect(shown()).toBe('12345');
      expect(input().value).toBe('12345');
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('keeps a required partial code invalid after a reset leaves it unchanged', async () => {
      await render(
        <form>
          <Harness
            name='code'
            required
            defaultValue='12'
          />
          <button type='reset'>Reset</button>
        </form>,
      );
      await focusCode();
      await userEvent.keyboard('3');
      await userEvent.keyboard('{Backspace}');
      await expect.poll(shown).toBe('12');
      expect(input().validity.tooShort).toBe(true);
      await click(query.button('Reset'));
      await sleep();
      expect(input().value).toBe('12');
      expect(input().validity.valid).toBe(false);
    });

    it('moves the active slot back to the start when the form resets while focused', async () => {
      await render(
        <form data-testid='form'>
          <Harness name='code' />
        </form>,
      );
      await focusCode();
      await type('123456');
      await expect.poll(() => slots()[5]).toHaveAttribute('data-active');
      const form = screen.getByTestId('form');
      if (!(form instanceof HTMLFormElement)) {
        throw new Error('No form');
      }
      act(() => form.reset());
      await sleep();
      expect(input()).toHaveFocus();
      await expect.poll(() => slots()[0]).toHaveAttribute('data-active');
      expect(slots()[5]).not.toHaveAttribute('data-active');
    });
  });

  describe('disabled', () => {
    it('cannot be typed into or submitted', async () => {
      await render(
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
      await render(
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
      await focusCode();
      await type('34');
      await paste('3456');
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
      await render(
        <Otp.Root
          maxLength={4}
          defaultValue='1234'
        >
          <Otp.Input aria-label='Verification code' />
          <Slots />
          <ClearButton />
        </Otp.Root>,
      );
      await click(query.button('Clear'));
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
      await render(
        <Otp.Root
          maxLength={4}
          defaultValue='1234'
        >
          <Otp.Input aria-label='Verification code' />
          <Slots />
          <FocusSecond />
        </Otp.Root>,
      );
      await click(query.button('Second'));
      expect(document.activeElement).toBe(input());
      expect(caret()).toEqual([1, 2]);
    });
  });
});
