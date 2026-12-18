'use client';

import { logger } from '@clerk/shared/logger';
import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';

import { LinkConsumer } from './link-consumer';
import type { HasRoute, SegmentParts } from './location';
import type { Slot } from './slot';
import { virtualIdsOf } from './slot';

/*
  The page's segment owners, and the segments of virtual mode

  Every mounted router scope and modal host counts itself in here with its slot and its routing
  mode, whatever the mode. The slot is its routingKey, or the page's default slot without one, which
  a path-mode owner holds too. The segment of an owner in a URL mode is not here: it lives in the
  URL.

  Virtual mode has no URL, so its segments live here too, keyed by slot, and in the default slot by
  the component's name as well, so that one component never finds the page another left there. We keep them in a
  centralized place instead of in each component so that they behave the same as a url in the other
  modes: a segment outlives the component, and it can be written to from the outside, by a modal that
  opens a surface at a page or by a return after a redirect.

  For example, in hash mode a modal would have to remove itself from the hash on close. We want that
  same behavior in virtual mode so each mode behaves identically and the components don't have to
  reason about the differences.

  We only need the external behavior to match the other modes however, so internally we keep state
  in a map instead of trying to cram it into a single "url"-like string. Nothing is encoded since it
  never goes into a real url.

  A virtual segment lives for as long as its slot has a virtual owner, the way a pathname lives for
  as long as the host is on that route. When the last virtual owner of a slot leaves, the sweep below
  drops the segment. Only a slot that has had a virtual owner is swept, so a segment written ahead of
  a later mount survives until that owner has come and gone. Counting in store state, and sweeping
  after the commit, is what makes an owner replaced in the same commit (a modal reopened mid-exit,
  StrictMode's doubled effects) keep its segment: the count never reaches zero in a committed state.
*/

export type VirtualEntries = ReadonlyMap<string, SegmentParts>;

export type VirtualWrite = (slot: string, parts: SegmentParts | undefined) => void;

export interface Owner extends Slot {
  scope: boolean;
  hasRoute?: HasRoute;
}

export type Owners = ReadonlyArray<Owner>;

export interface UrlUser {
  knowsRoutes: boolean;
  onHandedOver: () => void;
}

export type UrlUsers = ReadonlyArray<UrlUser>;

export interface OwnerRegistryActions {
  write: VirtualWrite;
  own: (owner: Owner) => () => void;
  owners: () => Owners;
  addUrlUser: (user: UrlUser) => () => void;
  urlUsers: () => UrlUsers;
  markReady: () => void;
  isReady: () => boolean;
}

const VirtualEntriesContext = createContext<VirtualEntries | undefined>(undefined);
const OwnerRegistryActionsContext = createContext<OwnerRegistryActions | undefined>(undefined);

export interface OwnerRegistryProviderProps {
  initial?: Record<string, SegmentParts>;
  children: ReactNode;
}

export function OwnerRegistryProvider({ initial, children }: OwnerRegistryProviderProps) {
  const [entries, setEntries] = useState<VirtualEntries>(() => new Map(Object.entries(initial ?? {})));
  const [owners, setOwners] = useState<Owners>(() => []);
  const [urlUsers, setUrlUsers] = useState<UrlUsers>(() => []);
  const [actions] = useState<OwnerRegistryActions>(() => {
    const write: VirtualWrite = (slot, parts) => {
      setEntries(previous => {
        if (parts === undefined && !previous.has(slot)) {
          return previous;
        }
        const next = new Map(previous);
        if (parts === undefined) {
          next.delete(slot);
        } else {
          next.set(slot, parts);
        }
        return next;
      });
    };
    // Each list is kept twice. The state re-renders the provider, which runs the link consumer again.
    // The variable is what the consumer reads, since it runs before React has rendered the new state.
    let current: Owners = [];
    let users: UrlUsers = [];
    let ready = false;
    return {
      write,
      urlUsers: () => users,
      addUrlUser: user => {
        users = [...users, user];
        setUrlUsers(users);
        return () => {
          users = users.filter(other => other !== user);
          setUrlUsers(users);
        };
      },
      markReady: () => {
        ready = true;
      },
      isReady: () => ready,
      owners: () => current,
      own: owner => {
        const entry = { ...owner };
        current = [...current, entry];
        setOwners(current);
        return () => {
          current = current.filter(other => other !== entry);
          setOwners(current);
        };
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
    const virtualNow = virtualIdsOf(owners);
    for (const id of virtualIdsOf(previous)) {
      if (!virtualNow.has(id)) {
        const expected = entries.get(id);
        setEntries(current => {
          if (expected === undefined || current.get(id) !== expected) {
            return current;
          }
          const next = new Map(current);
          next.delete(id);
          return next;
        });
      }
    }
  }, [owners, entries]);

  useEffect(() => {
    warnOnSharedSlots(owners);
  }, [owners]);

  return (
    <OwnerRegistryActionsContext.Provider value={actions}>
      <VirtualEntriesContext.Provider value={entries}>
        {children}
        <LinkConsumer
          owners={owners}
          urlUsers={urlUsers}
          actions={actions}
        />
      </VirtualEntriesContext.Provider>
    </OwnerRegistryActionsContext.Provider>
  );
}

function missingProvider(): never {
  throw new Error('[Clerk] Mosaic routing must be used within a <MosaicProvider>.');
}

export function useVirtualEntries(): VirtualEntries {
  return useContext(VirtualEntriesContext) ?? missingProvider();
}

export function useOwnerRegistry(): OwnerRegistryActions {
  return useContext(OwnerRegistryActionsContext) ?? missingProvider();
}

export function useVirtualWrite(): VirtualWrite {
  return useOwnerRegistry().write;
}

// The parts of a slot's segment, or undefined when it has none. The array comes straight from the
// map, so it keeps its identity until that segment is written again.
export function useVirtualSegment(slot: string): SegmentParts | undefined {
  return useVirtualEntries().get(slot);
}

function contains(outer: string, inner: string): boolean {
  return inner === outer || inner.startsWith(`${outer}/`);
}

function onDifferentPaths(first: Owner, second: Owner): boolean {
  return (
    first.mode === 'path' &&
    second.mode === 'path' &&
    !contains(first.base, second.base) &&
    !contains(second.base, first.base)
  );
}

function describe(owner: Owner): string {
  return owner.name ?? (owner.modal ? 'a modal' : 'a routed component');
}

function warnOnSharedSlots(owners: Owners): void {
  const holders = owners.filter(owner => !(owner.modal && owner.scope));
  for (const [index, first] of holders.entries()) {
    const second = holders.slice(index + 1).find(owner => owner.key === first.key && !onDifferentPaths(first, owner));
    if (second !== undefined) {
      logger.warnOnce(
        `[Clerk] ${describe(first)} and ${describe(second)} on this page share a route, so one can open a page meant for the other. Give one of them its own routingKey, or its own path in path routing. This matters in virtual routing too: links, and returns from OAuth or an email, use the key to find the right component.`,
      );
    }
  }
}
