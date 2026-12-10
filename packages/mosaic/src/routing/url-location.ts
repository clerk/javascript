import { logger } from '@clerk/shared/logger';

import { normalizeBase } from './base-path';
import type { SegmentParts } from './location';
import {
  decodeHashPath,
  decodeParts,
  decodeValue,
  encodeParts,
  encodeValue,
  formatHash,
  readHash,
  readPair,
  writableHash,
  writePair,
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
      return refuseSlash(parts);
    },
  };
}

const refuseSlash = (parts: SegmentParts) =>
  parts.some(part => part.includes('/'))
    ? `[Clerk] "${parts.join('/')}" was not navigated to: a part cannot hold a slash, which reads back as two parts.`
    : undefined;

const refuseEmptyPart = (parts: SegmentParts) =>
  parts.includes('')
    ? `[Clerk] "${parts.join('/')}" was not navigated to: an empty part reads back as a doubled slash.`
    : refuseSlash(parts);

function decodeOwned(raw: string): SegmentParts {
  return decodeValue(raw) ?? [];
}

function ownedValue(raw: string | undefined): string | undefined {
  return raw !== undefined && decodeValue(raw) !== undefined ? raw : undefined;
}

function written(encoded: string, modal: boolean): string | undefined {
  return !modal && encoded === '/' ? undefined : encoded;
}

function createQueryCodec(name: string, modal: boolean): SegmentCodec {
  return {
    field: 'search',
    read: body => ownedValue(readPair(body, name)),
    write: (body, encoded) => writePair(body, name, written(encoded, modal)),
    clear: body => writePair(body, name, undefined),
    decode: decodeOwned,
    encode: encodeValue,
    refuse: refuseEmptyPart,
  };
}

function createHashCodec(key: string | undefined, modal: boolean): SegmentCodec {
  if (key === undefined) {
    return {
      field: 'hash',
      read: hash => readHash(hash)?.path,
      write: (hash, encoded) => formatHash({ ...writableHash(hash), path: written(encoded, false) }),
      clear: hash => formatHash({ ...writableHash(hash), path: undefined }),
      decode: decodeHashPath,
      encode: encodeValue,
      refuse: refuseEmptyPart,
    };
  }
  return {
    field: 'hash',
    read: hash => ownedValue(readPair(readHash(hash)?.pairs ?? '', key)),
    write: (hash, encoded) => {
      const slots = writableHash(hash);
      return formatHash({ ...slots, pairs: writePair(slots.pairs, key, written(encoded, modal)) });
    },
    clear: hash => {
      const slots = writableHash(hash);
      return formatHash({ ...slots, pairs: writePair(slots.pairs, key, undefined) });
    },
    decode: decodeOwned,
    encode: encodeValue,
    refuse: refuseEmptyPart,
  };
}

export interface CodecSlot {
  mode: UrlRoutingMode;
  base: string;
  key: string | undefined;
  modal: boolean;
}

export function createSegmentCodec({ mode, base, key, modal }: CodecSlot, queryParam: string): SegmentCodec {
  switch (mode) {
    case 'path':
      return createPathCodec(base);
    case 'query':
      return createQueryCodec(key ?? queryParam, modal);
    case 'hash':
      return createHashCodec(key, modal);
  }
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
