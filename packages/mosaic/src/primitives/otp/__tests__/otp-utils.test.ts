import { describe, expect, it } from 'vitest';

import {
  fitsPattern,
  focusSelection,
  insertCode,
  isActiveSlot,
  keySelection,
  pastedCode,
  patternAttribute,
  pressSelection,
  sanitize,
  slotSelection,
} from '../otp-utils';

const ltr = { previousKey: 'ArrowLeft', nextKey: 'ArrowRight' };
const rtl = { previousKey: 'ArrowRight', nextKey: 'ArrowLeft' };

describe('patterns', () => {
  it('accepts characters by pattern', () => {
    expect(fitsPattern('123', 'digits')).toBe(true);
    expect(fitsPattern('12a', 'digits')).toBe(false);
    expect(fitsPattern('abC', 'letters')).toBe(true);
    expect(fitsPattern('a1B2', 'alphanumeric')).toBe(true);
    expect(fitsPattern('a-1', 'alphanumeric')).toBe(false);
  });

  it('keeps an outside value to what fits the pattern and the length', () => {
    expect(sanitize('12a3456789', 'digits', 6)).toBe('123456');
    expect(sanitize(' 1 2 ', 'digits', 6)).toBe('12');
  });

  it('drops spaces and dashes from a paste, and ignores one with anything else', () => {
    expect(pastedCode(' 123-456 ', 'digits')).toBe('123456');
    expect(pastedCode('123 456', 'digits')).toBe('123456');
    expect(pastedCode('123–456', 'digits')).toBe('123456');
    expect(pastedCode('Your code is 123456', 'digits')).toBeNull();
    expect(pastedCode('   ', 'digits')).toBeNull();
  });

  it('reads full-width and other scripts’ digits as plain ones', () => {
    expect(pastedCode('１２３', 'digits')).toBe('123');
    expect(pastedCode('٤٨٢٩١٣', 'digits')).toBe('482913');
    expect(pastedCode('۹۱۳ ۴۸۲', 'digits')).toBe('913482');
    expect(pastedCode('४८२', 'digits')).toBe('482');
    expect(pastedCode('A٤', 'alphanumeric')).toBe('A4');
    expect(pastedCode('Your code is ٤٨٢٩١٣', 'digits')).toBeNull();
  });
});

describe('editing', () => {
  it('inserts over the selection, cut to the length', () => {
    expect(insertCode('12', { start: 2, end: 2 }, '34', 6)).toBe('1234');
    expect(insertCode('123456', { start: 2, end: 3 }, '9', 6)).toBe('129456');
    expect(insertCode('1234', { start: 4, end: 4 }, '5678', 6)).toBe('123456');
  });

  it('replaces the value with a whole code, wherever the caret is', () => {
    expect(insertCode('12', { start: 1, end: 1 }, '654321', 6)).toBe('654321');
  });
});

describe('selection', () => {
  it('leaves a caret after a code that is not full, to take the next character', () => {
    expect(slotSelection({ start: 3, end: 3 }, null, 3, 6)).toBeNull();
  });

  it('selects the character after a caret inside the code', () => {
    expect(slotSelection({ start: 0, end: 0 }, null, 3, 6)).toMatchObject({ start: 0, end: 1 });
    expect(slotSelection({ start: 2, end: 2 }, { start: 1, end: 2 }, 4, 6)).toEqual({
      start: 2,
      end: 3,
      direction: 'forward',
    });
  });

  it('selects the slot before a selected slot when the caret goes back', () => {
    expect(slotSelection({ start: 3, end: 3 }, { start: 3, end: 4 }, 6, 6)).toEqual({
      start: 2,
      end: 3,
      direction: 'backward',
    });
  });

  it('selects the last character when the caret goes back from the empty slot at the end', () => {
    expect(slotSelection({ start: 3, end: 3 }, { start: 4, end: 4 }, 4, 6)).toMatchObject({ start: 3, end: 4 });
  });

  it('selects the last character of a full code from a caret at its end', () => {
    expect(slotSelection({ start: 6, end: 6 }, null, 6, 6)).toMatchObject({ start: 5, end: 6 });
  });

  it('keeps a real selection', () => {
    expect(slotSelection({ start: 0, end: 6 }, null, 6, 6)).toBeNull();
  });

  it('focuses after the code, or onto its last character when full', () => {
    expect(focusSelection(2, 6)).toEqual({ start: 2, end: 2 });
    expect(focusSelection(6, 6)).toEqual({ start: 5, end: 6 });
  });

  it('selects a pressed slot’s character, or the slot after the code', () => {
    expect(pressSelection(1, 4, 6)).toEqual({ start: 1, end: 2 });
    expect(pressSelection(5, 4, 6)).toEqual({ start: 4, end: 4 });
  });
});

describe('keys', () => {
  it('moves a slot at a time, and past the code to the empty slot after it', () => {
    expect(keySelection('ArrowLeft', { start: 2, end: 3 }, 4, 6, ltr)).toEqual({ start: 1, end: 2 });
    expect(keySelection('ArrowLeft', { start: 4, end: 4 }, 4, 6, ltr)).toEqual({ start: 3, end: 4 });
    expect(keySelection('ArrowLeft', { start: 0, end: 1 }, 4, 6, ltr)).toEqual({ start: 0, end: 1 });
    expect(keySelection('ArrowRight', { start: 1, end: 2 }, 4, 6, ltr)).toEqual({ start: 2, end: 3 });
    expect(keySelection('ArrowRight', { start: 3, end: 4 }, 4, 6, ltr)).toEqual({ start: 4, end: 4 });
  });

  it('swaps the arrows right to left', () => {
    expect(keySelection('ArrowLeft', { start: 1, end: 2 }, 4, 6, rtl)).toEqual({ start: 2, end: 3 });
    expect(keySelection('ArrowRight', { start: 1, end: 2 }, 4, 6, rtl)).toEqual({ start: 0, end: 1 });
  });

  it('goes to the first character on Home and ArrowUp, and after the code on End and ArrowDown', () => {
    expect(keySelection('Home', { start: 3, end: 3 }, 3, 6, ltr)).toEqual({ start: 0, end: 1 });
    expect(keySelection('ArrowUp', { start: 3, end: 3 }, 3, 6, ltr)).toEqual({ start: 0, end: 1 });
    expect(keySelection('End', { start: 0, end: 1 }, 3, 6, ltr)).toEqual({ start: 3, end: 3 });
    expect(keySelection('ArrowDown', { start: 0, end: 1 }, 3, 6, ltr)).toEqual({ start: 3, end: 3 });
    expect(keySelection('End', { start: 0, end: 1 }, 6, 6, ltr)).toEqual({ start: 5, end: 6 });
    expect(keySelection('Home', { start: 0, end: 0 }, 0, 6, ltr)).toEqual({ start: 0, end: 0 });
  });

  it('leaves other keys to the browser', () => {
    expect(keySelection('1', { start: 1, end: 2 }, 4, 6, ltr)).toBeNull();
    expect(keySelection('Backspace', { start: 1, end: 2 }, 4, 6, ltr)).toBeNull();
  });
});

describe('slots', () => {
  it('marks the slot under a caret, or every slot in a selection, as active', () => {
    expect([0, 1, 2, 3].map(index => isActiveSlot(index, { start: 2, end: 2 }))).toEqual([false, false, true, false]);
    expect([0, 1, 2, 3].map(index => isActiveSlot(index, { start: 1, end: 3 }))).toEqual([false, true, true, false]);
    expect(isActiveSlot(0, null)).toBe(false);
  });
});

describe('constraint validation', () => {
  it('asks for a whole code, so a partial one is invalid wherever it came from', () => {
    expect(patternAttribute('digits', 6, false)).toBe('[0-9]{6}');
    expect(patternAttribute('alphanumeric', 4, false)).toBe('[A-Za-z0-9]{4}');
  });

  it('leaves the length to minlength while the browser flags a typed code as too short', () => {
    expect(patternAttribute('digits', 6, true)).toBe('[0-9]*');
    expect(patternAttribute('letters', 6, true)).toBe('[A-Za-z]*');
  });
});
