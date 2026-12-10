import { normalizeBase } from './base-path';
import type { MosaicLocation } from './location';
import { type OwnerRegistryActions, useVirtualSegment } from './owner-registry';

// One segment of the page's virtual store, read and written as decoded parts. Nothing to encode:
// virtual state has no URL form until a codec projects it.
export function createVirtualLocation(basePath: string, actions: OwnerRegistryActions): MosaicLocation {
  const base = normalizeBase(basePath);
  return {
    useSegmentParts: () => useVirtualSegment(base),
    write: parts => actions.write(base, parts),
    clear: () => actions.write(base, undefined),
    own: () => actions.own({ base, mode: 'virtual' }),
  };
}
