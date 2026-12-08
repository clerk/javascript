/** The character set an Otp value is allowed to contain. */
export type OtpPattern = 'numeric' | 'alpha' | 'alphanumeric';

// Each pattern maps to a regex that matches the characters to *strip*.
const DISALLOWED: Record<OtpPattern, RegExp> = {
  numeric: /[^0-9]/g,
  alpha: /[^a-zA-Z]/g,
  alphanumeric: /[^a-zA-Z0-9]/g,
};

/** The `inputMode` best suited to a pattern's on-screen keyboard. */
export function inputModeForPattern(pattern: OtpPattern): 'numeric' | 'text' {
  return pattern === 'numeric' ? 'numeric' : 'text';
}

/**
 * Strips whitespace and any characters disallowed by `pattern`, capitalizes
 * what is left when `uppercase` is set, then clamps the result to `length`
 * characters. Used for every value the field accepts — typing, pasting, and
 * controlled/default values — so state can never hold an out-of-range,
 * overflowing or wrongly cased string.
 */
export function sanitize(value: string, pattern: OtpPattern, length: number, uppercase: boolean): string {
  const allowed = value.replace(/\s/g, '').replace(DISALLOWED[pattern], '');
  // Capitalize after stripping: only ASCII is left, so no letter can grow into two (`ß` to `SS`).
  return (uppercase ? allowed.toUpperCase() : allowed).slice(0, length);
}

/**
 * Overwrites the characters starting at `index` with `insert`, so typing or
 * pasting into a slot replaces that slot onward rather than shifting later
 * characters. The result is re-sanitized by the caller.
 */
export function replaceAt(current: string, index: number, insert: string): string {
  return current.slice(0, index) + insert + current.slice(index + insert.length);
}

/** Removes the character at `index`, closing the gap. */
export function removeAt(current: string, index: number): string {
  if (index < 0 || index >= current.length) {
    return current;
  }
  return current.slice(0, index) + current.slice(index + 1);
}
