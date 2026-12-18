import { normalizeBase } from './base-path';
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

// ('', '/modal/user') -> '.modal.user'    ('clerk', '/user') -> 'clerk.user'
export function paramKey(prefix: string, base: string): string {
  return prefix + normalizeBase(base).replaceAll('/', '.');
}

export const LINK_PREFIX = '__clerk_link';

export function linkKey(prefix: string, base: string): string {
  return prefix + (normalizeBase(base) || '/').replaceAll('/', '.');
}

function linkBase(prefixes: ReadonlyArray<string>, key: string): string | undefined {
  const prefix = prefixes.find(prefix => key.startsWith(`${prefix}.`));
  return prefix === undefined ? undefined : normalizeBase(key.slice(prefix.length).replaceAll('.', '/'));
}

export function readLinks(body: string, prefixes: ReadonlyArray<string>): Map<string, SegmentParts> {
  const links = new Map<string, SegmentParts>();
  for (const [key, value] of new URLSearchParams(body)) {
    const base = linkBase(prefixes, key);
    if (base !== undefined) {
      links.set(base, decodeParts(value));
    }
  }
  return links;
}

export function withoutLinks(body: string, prefixes: ReadonlyArray<string>): string {
  const params = new URLSearchParams(body);
  for (const key of [...params.keys()]) {
    if (linkBase(prefixes, key) !== undefined) {
      params.delete(key);
    }
  }
  return params.toString();
}

const CLERK_PARAM_PREFIX = '__clerk_';

// The query a redirect comes back with on a page the host owns: the page's own with the params the
// return brings back set on it. Clerk's params on the page were instructions for this visit, such
// as a ticket or an email link's status, and would be read as new ones on the way back, so they are
// left out. A key under one of the routing prefixes is the router's, whatever the prefix is.
export function withReturnParams(
  body: string,
  returned: URLSearchParams,
  routingPrefixes: ReadonlyArray<string>,
): string {
  const params = new URLSearchParams(body);
  for (const key of [...params.keys()]) {
    if (key.startsWith(CLERK_PARAM_PREFIX) && !routingPrefixes.some(prefix => key.startsWith(`${prefix}.`))) {
      params.delete(key);
    }
  }
  returned.forEach((value, key) => params.set(key, value));
  return params.toString();
}

export interface Fragment {
  parts: SegmentParts;
  params: URLSearchParams;
}

export function readFragment(hash: string): Fragment | undefined {
  if (!hash.startsWith('/')) {
    return undefined;
  }
  const at = hash.indexOf('?');
  const path = at === -1 ? hash : hash.slice(0, at);
  return {
    parts: decodeParts(
      path
        .split('/')
        .filter(part => part !== '')
        .join('/'),
    ),
    params: new URLSearchParams(at === -1 ? '' : hash.slice(at + 1)),
  };
}

export function withParams(body: string, params: URLSearchParams): string {
  const merged = new URLSearchParams(body);
  for (const key of new Set(params.keys())) {
    merged.delete(key);
    for (const value of params.getAll(key)) {
      merged.append(key, value);
    }
  }
  return merged.toString();
}

// The query string and the hash spell a segment as one pair, `.user=security&.modal.user=`, read
// and written as URLSearchParams, so every pair comes out in its canonical spelling and the parts
// are encoded twice: once as parts text, once by the param.
export function readParam(body: string, key: string): string | undefined {
  return new URLSearchParams(body).getAll(key).at(-1);
}

export function writeParam(body: string, key: string, value: string | undefined): string {
  const params = new URLSearchParams(body);
  if (value === undefined) {
    params.delete(key);
  } else {
    params.set(key, value);
  }
  return params.toString();
}
