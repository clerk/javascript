import type { MosaicLocation } from './location';
import { type OwnerRegistryActions, useVirtualSegment } from './owner-registry';
import type { Slot } from './slot';
import { slotId, virtualId } from './slot';

// One segment of the page's virtual store, read and written as decoded parts. Nothing to encode:
// virtual state has no URL form until a codec projects it.
export function createVirtualLocation(slot: Slot, actions: OwnerRegistryActions): MosaicLocation {
  const id = virtualId(slotId(slot), slot.name);
  return {
    useSegmentParts: () => useVirtualSegment(id),
    write: parts => actions.write(id, parts),
    clear: () => actions.write(id, undefined),
    hasRendered: () => true,
    own: hasRoute =>
      actions.own({
        slot: slotId(slot),
        mode: 'virtual',
        base: '',
        modal: slot.modal,
        scope: true,
        name: slot.name,
        hasRoute,
      }),
  };
}
