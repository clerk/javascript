import { hasUrlInFragment } from '@clerk/shared/internal/clerk-js/url';
import { logger } from '@clerk/shared/logger';

import { normalizeBase } from './base-path';
import type { SegmentParts } from './location';
import {
  decodeParts,
  encodeParts,
  linkKey,
  paramKey,
  readLinks,
  readParam,
  withoutLinks,
  writeParam,
} from './url-params';
import type { HostUrl } from './window-location';

export type UrlRoutingMode = 'path' | 'hash' | 'query';

// A codec for how to read and write a specific segment to the url
// This gets created and works differently per routing mode and the field
// holds 'pathname', 'search' or 'hash', so it can be used to pluck the
// correct value from a Url.
export interface SegmentCodec {
  field: keyof HostUrl;
  read: (value: string) => string | undefined;
  write: (value: string, encoded: string) => string;
  clear: (value: string) => string;
  decode: (encoded: string) => SegmentParts;
  encode: (parts: SegmentParts) => string;
  refuse?: (parts: SegmentParts) => string | undefined;
}

function decodePart(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

const isDotPart = (part: string) => part === '.' || part === '..';

function createPathCodec(basePath: string): SegmentCodec {
  const base = normalizeBase(basePath);
  const prefix = base === '' ? [] : base.slice(1).split('/').map(decodePart);
  if (prefix.some(isDotPart) || /[?#]/.test(base)) {
    logger.warnOnce(
      `[Clerk] "${basePath}" cannot be routed under in the pathname: a "?" or "#", or a part that is "." or "..", does not survive a URL. Nothing written under it will come back.`,
    );
  }
  const write = (_pathname: string, encoded: string) => (encoded === '' ? base || '/' : `${base}/${encoded}`);
  return {
    field: 'pathname',
    read: pathname => {
      const parts = pathname === '/' ? [] : pathname.slice(1).split('/');
      if (parts.length > 0 && parts[parts.length - 1] === '') {
        parts.pop();
      }
      if (parts.length < prefix.length || prefix.some((part, index) => decodePart(parts[index] ?? '') !== part)) {
        return undefined;
      }
      return parts.slice(prefix.length).join('/');
    },
    write,
    clear: pathname => write(pathname, ''),
    decode: decodeParts,
    encode: encodeParts,
    refuse: parts => {
      if (parts.some(isDotPart)) {
        return `[Clerk] "${parts.join('/')}" was not navigated to: a part that is "." or ".." resolves away in a pathname.`;
      }
      if (parts.includes('')) {
        return `[Clerk] "${parts.join('/')}" was not navigated to: an empty part reads back as a doubled or trailing slash in a pathname.`;
      }
      return undefined;
    },
  };
}

function createParamCodec(field: 'search' | 'hash', key: string): SegmentCodec {
  if (key === '') {
    logger.warnOnce(
      `[Clerk] ${field === 'hash' ? 'Hash' : 'Query'} routing with an empty key prefix needs a "path" other than "/" or a key prefix, or its param has no name.`,
    );
  }
  return {
    field,
    read: body => readParam(body, key),
    write: (body, encoded) => writeParam(body, key, encoded),
    clear: body => writeParam(body, key, undefined),
    decode: decodeParts,
    encode: encodeParts,
    refuse: parts =>
      parts.includes('')
        ? `[Clerk] "${parts.join('/')}" was not navigated to: an empty part reads back as no part at all.`
        : undefined,
  };
}

export interface KeyPrefixes {
  query: string;
  hash: string;
}

export function createSegmentCodec(mode: UrlRoutingMode, basePath: string, prefixes: KeyPrefixes): SegmentCodec {
  switch (mode) {
    case 'path':
      return createPathCodec(basePath);
    case 'query':
      return createParamCodec('search', paramKey(prefixes.query, basePath));
    case 'hash':
      return createParamCodec('hash', paramKey(prefixes.hash, basePath));
  }
}

export function createLinkCodec(prefix: string, basePath: string): SegmentCodec {
  return createParamCodec('search', linkKey(prefix, basePath));
}

export function urlOf({ pathname, search, hash }: HostUrl): string {
  return `${pathname}${search === '' ? '' : `?${search}`}${hash === '' ? '' : `#${hash}`}`;
}

// The URL with the parts written under the codec's base, everything outside the segment as it was
export function withParts(codec: SegmentCodec, url: HostUrl, parts: SegmentParts): HostUrl | undefined {
  const refused = codec.refuse?.(parts);
  if (refused !== undefined) {
    logger.warnOnce(refused);
    return undefined;
  }
  return { ...url, [codec.field]: codec.write(url[codec.field], codec.encode(parts)) };
}

export function urlWith(codec: SegmentCodec, url: HostUrl, parts: SegmentParts): string | undefined {
  const written = withParts(codec, url, parts);
  return written === undefined ? undefined : urlOf(written);
}

export function urlWithout(codec: SegmentCodec, url: HostUrl): string {
  return urlOf({ ...url, [codec.field]: codec.clear(url[codec.field]) });
}

export function isUnder(pathname: string, base: string): boolean {
  return createPathCodec(base).read(pathname) !== undefined;
}

// The route and params clerk-js puts in the fragment for the legacy components,
// `/sign-up#/continue?redirect_url=...`: its parts, and the query string with its params over the
// query's of the same name. Every value of a repeated key is kept, which the merge in
// `@clerk/shared` does not do.
export function readLegacyFragment(url: HostUrl): { parts: SegmentParts; search: string } | undefined {
  if (!hasUrlInFragment(`#${url.hash}`)) {
    return undefined;
  }
  const [route = '', ...rest] = url.hash.split('?');
  const params = new URLSearchParams(url.search);
  const theirs = new URLSearchParams(rest.join('?'));
  new Set(theirs.keys()).forEach(key => params.delete(key));
  theirs.forEach((value, key) => params.append(key, value));
  return { parts: decodeParts(route.split('/').filter(Boolean).join('/')), search: params.toString() };
}

// The link a URL has for one base: a param that names it, or else the route in a legacy fragment
// when the base's owner takes one. A fragment with params alone has no route, so it is no link.
export function linkTo(
  url: HostUrl,
  base: string,
  prefixes: ReadonlyArray<string>,
  takesFragment: boolean,
): SegmentParts | undefined {
  const named = readLinks(url.search, prefixes).get(normalizeBase(base));
  if (named !== undefined || !takesFragment) {
    return named;
  }
  const route = readLegacyFragment(url)?.parts;
  return route === undefined || route.length === 0 ? undefined : route;
}

// The URL as the link to one base leaves it: without the param that names the base and, when the
// base's owner takes a legacy fragment, with the fragment's params in the query string and the
// fragment gone. The same object when there is nothing to take out.
export function withoutLinkTo(
  url: HostUrl,
  base: string,
  prefixes: ReadonlyArray<string>,
  takesFragment: boolean,
): HostUrl {
  const taken = takesFragment ? readLegacyFragment(url) : undefined;
  const merged = taken === undefined ? url : { ...url, search: taken.search, hash: '' };
  const search = withoutLinks(merged.search, prefixes, base);
  return search === merged.search ? merged : { ...merged, search };
}
