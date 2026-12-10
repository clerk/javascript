import { SIGN_IN_INITIAL_VALUE_KEYS, SIGN_UP_INITIAL_VALUE_KEYS } from '@clerk/shared/internal/clerk-js/constants';

import type { SegmentParts } from './location';

// Parts as text: encoded one by one and joined with `/`. The split happens on the encoded form, so
// an encoded slash stays inside its part, and each part is decoded exactly once. The URL is anyone's
// to write, so a malformed escape reads as no parts rather than throwing.
export function encodeParts(parts: SegmentParts): string {
  return parts.map(encodeURIComponent).join('/');
}

export function decodeParts(raw: string): SegmentParts {
  if (raw === '') {
    return [];
  }
  try {
    return raw.split('/').map(decodeURIComponent);
  } catch {
    return [];
  }
}

export function encodeValue(parts: SegmentParts): string {
  return `/${encodeParts(parts)}`;
}

function withoutTrailingEmpty(parts: SegmentParts): SegmentParts {
  return parts.at(-1) === '' ? parts.slice(0, -1) : parts;
}

export function decodeValue(value: string): SegmentParts | undefined {
  if (value.startsWith('/')) {
    return withoutTrailingEmpty(decodeParts(value.slice(1)));
  }
  if (!/^%2f/i.test(value)) {
    return undefined;
  }
  try {
    const text = decodeURIComponent(value).slice(1);
    return text === '' ? [] : withoutTrailingEmpty(text.split('/'));
  } catch {
    return [];
  }
}

export function decodePairValue(value: string): SegmentParts | undefined {
  return decodeValue(value.replaceAll('+', '%20'));
}

function pairsOf(body: string): string[] {
  return body === '' ? [] : body.split('&');
}

function nameOf(pair: string): string {
  const at = pair.indexOf('=');
  return at === -1 ? pair : pair.slice(0, at);
}

function valueOf(pair: string): string | undefined {
  const at = pair.indexOf('=');
  return at === -1 ? undefined : pair.slice(at + 1);
}

export function readPair(body: string, name: string): string | undefined {
  let value: string | undefined;
  for (const pair of pairsOf(body)) {
    if (nameOf(pair) === name) {
      value = valueOf(pair);
    }
  }
  return value;
}

export function writePair(body: string, name: string, value: string | undefined): string {
  const pairs = pairsOf(body);
  const at = pairs.findIndex(pair => nameOf(pair) === name);
  const rest = pairs.filter(pair => nameOf(pair) !== name);
  if (value !== undefined) {
    rest.splice(at === -1 ? rest.length : at, 0, `${name}=${value}`);
  }
  return rest.join('&');
}

export function withPairs(body: string, pairs: string): string {
  const added = pairsOf(pairs);
  const result: string[] = [];
  const placed = new Set<string>();
  for (const pair of pairsOf(body)) {
    const name = nameOf(pair);
    const replacements = added.filter(other => nameOf(other) === name);
    if (replacements.length === 0) {
      result.push(pair);
    } else if (!placed.has(name)) {
      placed.add(name);
      result.push(...replacements);
    }
  }
  return [...result, ...added.filter(pair => !placed.has(nameOf(pair)))].join('&');
}

export interface HashSlots {
  path: string | undefined;
  pairs: string;
}

export function readHash(hash: string): HashSlots | undefined {
  if (hash.startsWith('/')) {
    const at = hash.indexOf('?');
    const path = at === -1 ? hash : hash.slice(0, at);
    return {
      path: `/${path
        .split('/')
        .filter(part => part !== '')
        .join('/')}`,
      pairs: at === -1 ? '' : hash.slice(at + 1),
    };
  }
  return hash.includes('=') ? { path: undefined, pairs: hash } : undefined;
}

export function writableHash(hash: string): HashSlots {
  return readHash(hash) ?? { path: undefined, pairs: hash };
}

export function formatHash({ path, pairs }: HashSlots): string {
  if (path === undefined) {
    return pairs;
  }
  return pairs === '' ? path : `${path}?${pairs}`;
}

const CLERK_PARAM_PREFIX = '__clerk_';

const FLOW_PARAMS: ReadonlySet<string> = new Set([
  'redirect_url',
  'sign_in_force_redirect_url',
  'sign_in_fallback_redirect_url',
  'sign_up_force_redirect_url',
  'sign_up_fallback_redirect_url',
  ...SIGN_IN_INITIAL_VALUE_KEYS,
  ...SIGN_UP_INITIAL_VALUE_KEYS,
]);

export function isFlowParam(name: string): boolean {
  return FLOW_PARAMS.has(name) || name.startsWith(CLERK_PARAM_PREFIX);
}

function isSlotPair(pair: string): boolean {
  const value = valueOf(pair);
  return !isFlowParam(nameOf(pair)) && value !== undefined && decodeValue(value) !== undefined;
}

export function splitHashPairs(pairs: string): { flow: string; kept: string } {
  const flow: string[] = [];
  const kept: string[] = [];
  for (const pair of pairsOf(pairs)) {
    (isFlowParam(nameOf(pair)) ? flow : kept).push(pair);
  }
  return { flow: flow.join('&'), kept: kept.join('&') };
}

export function slotNames(pairs: string): string[] {
  return pairsOf(pairs).filter(isSlotPair).map(nameOf);
}

// The query a redirect comes back with on a page the host owns: the page's own with the params the
// return brings back set on it. Clerk's params on the page were instructions for this visit, such
// as a ticket or an email link's status, and would be read as new ones on the way back, so they are
// left out.
export function withReturnParams(body: string, returned: URLSearchParams): string {
  const kept = pairsOf(body)
    .filter(pair => !nameOf(pair).startsWith(CLERK_PARAM_PREFIX))
    .join('&');
  return withPairs(kept, returned.toString());
}
