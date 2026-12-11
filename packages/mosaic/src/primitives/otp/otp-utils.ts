/** The character set an Otp value is allowed to contain. */
export type OtpPattern = 'digits' | 'letters' | 'alphanumeric';

export interface OtpSelection {
  start: number;
  end: number;
}

const CHARACTER: Record<OtpPattern, RegExp> = {
  digits: /^[0-9]$/,
  letters: /^[A-Za-z]$/,
  alphanumeric: /^[A-Za-z0-9]$/,
};

const PATTERN_CLASS: Record<OtpPattern, string> = {
  digits: '[0-9]',
  letters: '[A-Za-z]',
  alphanumeric: '[A-Za-z0-9]',
};

export function inputModeForPattern(pattern: OtpPattern): 'numeric' | 'text' {
  return pattern === 'digits' ? 'numeric' : 'text';
}

export function fitsPattern(text: string, pattern: OtpPattern): boolean {
  return Array.from(text).every(char => CHARACTER[pattern].test(char));
}

export function isValidCode(value: string, pattern: OtpPattern, length: number): boolean {
  return value.length <= length && fitsPattern(value, pattern);
}

export function sanitize(value: string, pattern: OtpPattern, length: number): string {
  return Array.from(value)
    .filter(char => CHARACTER[pattern].test(char))
    .join('')
    .slice(0, length);
}

export function patternAttribute(pattern: OtpPattern, length: number, tooShort: boolean): string {
  return `${PATTERN_CLASS[pattern]}${tooShort ? '*' : `{${length}}`}`;
}

export function pastedCode(text: string, pattern: OtpPattern): string | null {
  const code = text.normalize('NFKC').replace(/[\s \-‐-―]/g, '');
  if (!code) {
    return null;
  }
  if (fitsPattern(code, pattern)) {
    return code;
  }
  const plain = plainDigits(code);
  return fitsPattern(plain, pattern) ? plain : null;
}

export function insertCode(value: string, selection: OtpSelection, text: string, length: number): string {
  if (text.length >= length) {
    return text.slice(0, length);
  }
  return (value.slice(0, selection.start) + text + value.slice(selection.end)).slice(0, length);
}

export function slotSelection(
  selection: OtpSelection,
  previous: OtpSelection | null,
  valueLength: number,
  length: number,
): (OtpSelection & { direction: 'forward' | 'backward' }) | null {
  const caret = selection.start;
  if (selection.start !== selection.end || valueLength === 0) {
    return null;
  }
  if (caret === valueLength && valueLength < length) {
    return null;
  }
  if (caret >= length) {
    return { start: length - 1, end: length, direction: 'backward' };
  }
  if (caret === 0) {
    return { start: 0, end: 1, direction: 'forward' };
  }
  const backward = previous !== null && caret < previous.end;
  const wasInserting = previous !== null && previous.start === previous.end && previous.start < length;
  const index = backward && !wasInserting ? caret - 1 : caret;
  return { start: index, end: index + 1, direction: backward ? 'backward' : 'forward' };
}

export function focusSelection(valueLength: number, length: number): OtpSelection {
  return valueLength >= length ? { start: length - 1, end: length } : { start: valueLength, end: valueLength };
}

export function pressSelection(index: number, valueLength: number, length: number): OtpSelection {
  if (index >= valueLength) {
    return focusSelection(valueLength, length);
  }
  return { start: index, end: index + 1 };
}

export function keySelection(
  key: string,
  selection: OtpSelection,
  valueLength: number,
  length: number,
  keys: { previousKey: string; nextKey: string },
): OtpSelection | null {
  const end = focusSelection(valueLength, length);
  if (key === 'Home' || key === 'ArrowUp') {
    return valueLength ? { start: 0, end: 1 } : end;
  }
  if (key === 'End' || key === 'ArrowDown') {
    return end;
  }
  if (key === keys.previousKey) {
    const step = selection.start === selection.end || selection.end - selection.start === 1 ? 1 : 0;
    const index = Math.max(0, selection.start - step);
    return valueLength ? { start: index, end: index + 1 } : end;
  }
  if (key === keys.nextKey) {
    const index = selection.start === selection.end ? selection.start : selection.start + 1;
    return index < valueLength ? { start: index, end: index + 1 } : end;
  }
  return null;
}

export function isActiveSlot(index: number, selection: OtpSelection | null): boolean {
  if (!selection) {
    return false;
  }
  return selection.start === selection.end
    ? index === selection.start
    : index >= selection.start && index < selection.end;
}

const decimalDigit = /\p{Nd}/u;

function plainDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, digit => {
    const code = digit.codePointAt(0) ?? 0;
    let start = code;
    while (decimalDigit.test(String.fromCodePoint(start - 1))) {
      start--;
    }
    return String((code - start) % 10);
  });
}
