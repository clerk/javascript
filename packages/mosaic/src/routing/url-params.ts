import { SIGN_IN_INITIAL_VALUE_KEYS, SIGN_UP_INITIAL_VALUE_KEYS } from '@clerk/shared/internal/clerk-js/constants';

import type { HasRoute, SegmentParts } from './location';
import type { Slot } from './slot';

// How a route is spelled in a URL, and the functions that read and write it while leaving everything
// else in the query string and the hash as the host wrote it.
//
//   parts      ['billing', 'st 1']                  decoded, what the rest of the routing works with
//   pathname   /user/billing/st%201                 path routing: each part encoded, under the base
//   query      ?route=/billing/st%201               query routing, or ?user=/billing/st%201 with a key
//   hash       #/billing/st%201?user=/security      a path for the default slot, then keyed pairs
//              #user=/security                      or only keyed pairs
//              #top                                 anything else is the host's
//
// A value in a pair starts with a slash, which is what marks it as a route.

// Parts as text: encoded one by one and joined with `/`, each part decoded exactly once. A part holds
// no slash. The URL is anyone's to write, so a malformed escape reads as no parts rather than
// throwing.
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
  if (!value.startsWith('/')) {
    return undefined;
  }
  return value === '/' ? [] : withoutTrailingEmpty(value.slice(1).split('/'));
}

export function decodeHashPath(path: string): SegmentParts {
  return decodeParts(
    path
      .split('/')
      .filter(part => part !== '')
      .join('/'),
  );
}

function formDecode(text: string): string {
  return new URLSearchParams(`x=${text}`).get('x') ?? '';
}

function pairsOf(body: string): string[] {
  return body === '' ? [] : body.split('&');
}

function nameOf(pair: string): string {
  const at = pair.indexOf('=');
  return formDecode(at === -1 ? pair : pair.slice(0, at));
}

function valueOf(pair: string): string {
  const at = pair.indexOf('=');
  return at === -1 ? '' : formDecode(pair.slice(at + 1));
}

export function readPair(body: string, name: string): string | undefined {
  const pair = pairsOf(body)
    .filter(other => nameOf(other) === name)
    .at(-1);
  return pair === undefined ? undefined : valueOf(pair);
}

export function readRoute(body: string, name: string): string | undefined {
  const value = readPair(body, name);
  return value !== undefined && decodeValue(value) !== undefined ? value : undefined;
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
  const added = new Map<string, string[]>();
  for (const pair of pairsOf(pairs)) {
    const name = nameOf(pair);
    added.set(name, [...(added.get(name) ?? []), pair]);
  }
  const result: string[] = [];
  const placed = new Set<string>();
  for (const pair of pairsOf(body)) {
    const name = nameOf(pair);
    if (!added.has(name)) {
      result.push(pair);
    } else if (!placed.has(name)) {
      placed.add(name);
      result.push(...(added.get(name) ?? []));
    }
  }
  return [...result, ...[...added].flatMap(([name, own]) => (placed.has(name) ? [] : own))].join('&');
}

export interface HashSlots {
  path: string | undefined;
  pairs: string;
}

export function readHash(hash: string): HashSlots | undefined {
  if (hash.startsWith('/')) {
    const at = hash.indexOf('?');
    return { path: at === -1 ? hash : hash.slice(0, at), pairs: at === -1 ? '' : hash.slice(at + 1) };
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

export function splitHashPairs(pairs: string): { flow: string; kept: string } {
  const flow: string[] = [];
  const kept: string[] = [];
  for (const pair of pairsOf(pairs)) {
    (isFlowParam(nameOf(pair)) ? flow : kept).push(pair);
  }
  return { flow: flow.join('&'), kept: kept.join('&') };
}

// Whether a component should wait for the link consumer before it renders. These are asked before the
// component has registered, so when unsure they say yes: a wrong yes costs a moment of the fallback, a
// wrong no shows the first page before the right one. The consumer decides who gets the link in
// `defaultOwner`, so the two have to agree.
export function holdsParams(hash: string): boolean {
  const slots = readHash(hash);
  return slots?.path !== undefined && splitHashPairs(slots.pairs).flow !== '';
}

function mayHaveRoute(parts: SegmentParts, hasRoute: HasRoute): boolean {
  return parts.length > 0 && hasRoute(parts) !== false;
}

export function holdsRouteFor(hash: string, { mode, key, modal }: Slot, hasRoute: HasRoute): boolean {
  const slots = readHash(hash);
  if (slots === undefined) {
    return false;
  }
  if (key !== undefined) {
    return mode === 'virtual' && readRoute(slots.pairs, key) !== undefined;
  }
  if (modal || mode === 'hash' || slots.path === undefined) {
    return false;
  }
  return mode === 'path' || mayHaveRoute(decodeHashPath(slots.path), hasRoute);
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
