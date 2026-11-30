'use client';

import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';

import { normalizeBase } from './base-path';
import { LinkConsumer } from './link-consumer';
import type { SegmentParts } from './location';
import type { RoutingMode } from './use-mosaic-location';

/*
  The page's segment owners, and the segments of virtual mode

  Every mounted router scope counts itself in here with its base and its routing mode, whatever the
  mode. That is all the registry knows about an owner in a URL mode: its segment lives in the URL.

  Virtual mode has no URL, so its segments live here too, keyed by base. We keep them in a
  centralized place instead of in each component so that they behave the same as a url in the other
  modes: a segment outlives the component, and it can be written to from the outside, by a modal that
  opens a surface at a page or by a return after a redirect.

  For example, in hash mode a modal would have to remove itself from the hash on close. We want that
  same behavior in virtual mode so each mode behaves identically and the components don't have to
  reason about the differences.

  We only need the external behavior to match the other modes however, so internally we keep state
  in a map instead of trying to cram it into a single "url"-like string. Nothing is encoded since it
  never goes into a real url.

  A virtual segment lives for as long as its base has a virtual owner, the way a pathname lives for
  as long as the host is on that route. When the last virtual owner of a base leaves, the sweep below
  drops the segment. Only a base that has had a virtual owner is swept, so a segment written ahead of
  a later mount survives until that owner has come and gone. Counting in store state, and sweeping
  after the commit, is what makes an owner replaced in the same commit (a modal reopened mid-exit,
  StrictMode's doubled effects) keep its segment: the count never reaches zero in a committed state.
*/

export type VirtualEntries = ReadonlyMap<string, SegmentParts>;

export type VirtualWrite = (base: string, parts: SegmentParts | undefined) => void;

export interface Owner {
  base: string;
  mode: RoutingMode;
}

export type OwnerCounts = ReadonlyMap<string, Readonly<Partial<Record<RoutingMode, number>>>>;

export interface OwnerRegistryActions {
  write: VirtualWrite;
  own: (owner: Owner) => () => void;
  owners: () => OwnerCounts;
}

const VirtualEntriesContext = createContext<VirtualEntries | undefined>(undefined);
const OwnerCountsContext = createContext<OwnerCounts | undefined>(undefined);
const OwnerRegistryActionsContext = createContext<OwnerRegistryActions | undefined>(undefined);

export interface OwnerRegistryProviderProps {
  initial?: Record<string, SegmentParts>;
  modalBases?: ReadonlyArray<string>;
  children: ReactNode;
}

const NO_MODALS: ReadonlyArray<string> = [];

export function OwnerRegistryProvider({ initial, modalBases = NO_MODALS, children }: OwnerRegistryProviderProps) {
  const [entries, setEntries] = useState<VirtualEntries>(
    () => new Map(Object.entries(initial ?? {}).map(([base, parts]) => [normalizeBase(base), parts])),
  );
  const [owners, setOwners] = useState<OwnerCounts>(() => new Map());
  const [actions] = useState<OwnerRegistryActions>(() => {
    const write: VirtualWrite = (base, parts) => {
      setEntries(previous => {
        if (parts === undefined && !previous.has(base)) {
          return previous;
        }
        const next = new Map(previous);
        if (parts === undefined) {
          next.delete(base);
        } else {
          next.set(base, parts);
        }
        return next;
      });
    };
    let current: OwnerCounts = new Map();
    const count = (base: string, mode: RoutingMode, delta: number) => {
      const counts = current.get(base) ?? {};
      current = new Map(current).set(base, { ...counts, [mode]: (counts[mode] ?? 0) + delta });
      setOwners(current);
    };
    return {
      write,
      owners: () => current,
      own: ({ base, mode }) => {
        const key = normalizeBase(base);
        count(key, mode, 1);
        return () => count(key, mode, -1);
      },
    };
  });

  // The sweep runs after the commit in which a count reached zero. A write can land in between,
  // when a click opens a modal before the passive effects of the unmount commit have flushed, so
  // it only deletes the segment that was committed with the zero count, never a newer one.
  const previousOwners = useRef(owners);
  useEffect(() => {
    const previous = previousOwners.current;
    previousOwners.current = owners;
    for (const [base, counts] of previous) {
      if ((counts.virtual ?? 0) > 0 && (owners.get(base)?.virtual ?? 0) === 0) {
        const expected = entries.get(base);
        setEntries(current => {
          if (expected === undefined || current.get(base) !== expected) {
            return current;
          }
          const next = new Map(current);
          next.delete(base);
          return next;
        });
      }
    }
  }, [owners, entries]);

  return (
    <OwnerRegistryActionsContext.Provider value={actions}>
      <OwnerCountsContext.Provider value={owners}>
        <VirtualEntriesContext.Provider value={entries}>
          {children}
          <LinkConsumer
            owners={owners}
            modalBases={modalBases}
            actions={actions}
          />
        </VirtualEntriesContext.Provider>
      </OwnerCountsContext.Provider>
    </OwnerRegistryActionsContext.Provider>
  );
}

function missingProvider(): never {
  throw new Error('[Clerk] Mosaic routing must be used within a <MosaicProvider>.');
}

export function useVirtualEntries(): VirtualEntries {
  return useContext(VirtualEntriesContext) ?? missingProvider();
}

export function useOwnerCounts(): OwnerCounts {
  return useContext(OwnerCountsContext) ?? missingProvider();
}

export function useOwnerRegistry(): OwnerRegistryActions {
  return useContext(OwnerRegistryActionsContext) ?? missingProvider();
}

export function useVirtualWrite(): VirtualWrite {
  return useOwnerRegistry().write;
}

// The parts of a base's segment, or undefined when it has none. The array comes straight from the
// map, so it keeps its identity until that segment is written again.
export function useVirtualSegment(base: string): SegmentParts | undefined {
  return useVirtualEntries().get(normalizeBase(base));
}
