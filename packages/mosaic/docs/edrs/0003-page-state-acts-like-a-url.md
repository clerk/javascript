---
id: 3
title: 'Hold routing state above the components and make it behave like a URL'
summary: "The page's routing state is a map from slot to parts in MosaicProvider. A segment lives while its slot has a mounted owner. A modal is open exactly while its segment exists. Components hold no routing state in any mode."
status: accepted
implementation: shipped
implementation_note: 'src/routing/owner-registry.tsx, src/modals/modal-host.tsx. The URL modes keep the same contract without the map; see MEDR-0012.'
date: 2026-11-06
authors:
  - 'Fredrik Höglund <fredrik@clerk.dev>'
tags: [architecture, virtual, modals]
supersedes: null
superseded_by: null
---

## TL;DR

In virtual mode the owner registry in `MosaicProvider` holds a map keyed by slot, the component's `routingKey` or the page's default slot, [MEDR-0012](./0012-one-default-slot-per-page.md), one segment per slot. A location is one segment: it reads its own, writes its own, clears its own. A mounted `useRouterScope` counts itself in as an owner of its slot and mode, in every mode, and so does a mounted modal host for its modal's key; when a slot's last virtual owner leaves, the registry drops the segment after the commit. A modal host keeps no open flag: `open(options)` writes `initialParts(options)` to the modal's slot, `close()` clears it, and the content renders while the segment exists. Nothing a component does on mount or unmount writes to the location.

## Context

Legacy virtual state lived inside each component, so it could not be written before mount and did not behave like a URL. Lifting it gave modals a way to open at a page and made two profiles with different bases independent, but it also made the state outlive the component, which no URL does: a host that navigated away and back found the profile where it left it.

Rejected, in order: clearing on modal close only (left inline profiles stale); the component clearing on its own unmount (wipes a pre-mount write under StrictMode and puts mode knowledge in the component); a writer-keyed release that clears only what the leaving scope wrote (right for user navigations, wrong for a host's seed, which a URL would also drop); an ownership registry with takeover (correct, but a queue, two contexts and a provider). Owner counting with a post-commit sweep is what survived the contract suite, including an owner replaced in the same commit. On its own it treated a parked component as having left, which under `Activity` would reset a profile on Back and on every hide; parking in component state is what keeps that case. A `WeakMap` in the store keyed by the location was passed over because the component's own state already has the right lifetime. Parking from the same effect that owns the base, with the segment as a dependency, was tried and failed the outside-clear case: the cleanup also ran when the segment was cleared and the next run restored it.

## Decision

Routing state is a map above the components. A segment lives while its slot has an owner, counted in store state and swept after the commit; only a slot that has had an owner is swept, so a write ahead of a later mount survives. A component owns its segment only while its effects are live; when they stop it parks the segment in its own state, and when they run again it writes the segment back unless the slot was written meanwhile. The park happens only on hide, unmount or a change of location, never on a navigation; the scope renders from the parked segment while hidden, so the page's subtree keeps its state and resume has no flash; a park is tied to the location it came from, so a scope moved to another slot starts on that slot's root; and the parked value is consumed in render once a segment is present, so a segment cleared from outside shows the root. A truly unmounted component has no state to park in and starts fresh. A modal's open state is the presence of its segment, and its content loads whenever the segment is present, so a segment written from outside opens the modal fully. The sweep deletes only the segment committed with the zero count, never one written after it. In URL modes `own` only counts the owner in and nothing is parked, because the URL holds the segment; owners are counted by slot and mode, and only a slot's virtual owners sweep it.

## Consequences

- Leave and return starts fresh; a parked owner resumes where it was; an owner replaced mid-exit keeps its page; StrictMode changes nothing.
- A parked modal does not resume, since its content is inside a closed dialog; legacy closes modals on navigation too.
- The parked case is a todo in the contract suite until a React 19 test project exists, since React 18 cannot produce the cycle. The outside-clear case is in the suite, because it is the one a park that also ran on navigation got wrong.
- Back closes a modal and a URL with the segment opens one in the URL modes. A route in the hash writes a segment the same way in every mode, and a redirect returns through one, [MEDR-0013](./0013-routes-in-the-hash.md).
- A modal clears its own segment when the host's pathname changes, in every mode: the modal host records the page at each opening and on every `open()` it takes, and compares in a passive effect, closing through the handle's `close()`. In the URL modes a host navigation that drops the param closes the modal before the check runs, and one that carries the param to another page, a host that preserves its query string, meets the same close, with a replace that removes the param, so the mode does not change what a page change does; the rule was virtual-only first and widened for that case. Legacy closed modals on every Clerk navigation, hash steps included; here a change of the query string or the hash alone leaves a modal open, since in those modes its own steps live there. A deep link opens on the page it names and stays. The registry's virtual map is not scoped to a page, so an inline owner that stays mounted across pathnames keeps its segment. One race is accepted: a page that opens the same modal from its own mount effect, in the commit that changed the pathname, loses to the close, since the child's effect runs before the host's; an `open()` after that commit is kept, because it records the new page. Making the close a layout effect would win by phase ordering alone, which is the kind of timing rule this design avoids.
- Ownership arrives one commit after mount, so an owner's first redirect runs on its second commit.
- `useSegmentParts` returns `undefined` for a slot with no segment; a scope reads that as the root, a modal as closed.
- A URL location was expected to project the map so two writes in one tick could not clobber each other. [MEDR-0008](./0008-url-carriers.md) decided otherwise, and [MEDR-0012](./0012-one-default-slot-per-page.md) keeps it: a URL location reads and writes the URL directly, and the clobber is accepted.

## References

- `src/routing/owner-registry.tsx`, `src/routing/location.ts`, `src/modals/modal-host.tsx`
- `src/routing/__tests__/location-contract.test.tsx`
- [MEDR-0007](./0007-location-contract-suite.md)

## Changelog

- **2026-11-06**: Accepted.
- **2026-11-06**: Amended after review: render from the parked entry while hidden, park tied to its location, compare-and-delete in the sweep, content loaded on any entry.
- **2026-11-11**: Amended when the URL modes shipped: the projection consequence points at MEDR-0008.
- **2026-11-17**: Amended: links and the return after a redirect are MEDR-0010.
- **2026-11-24**: Amended: a virtual modal closes when the host's pathname changes.
- **2026-11-25**: Amended: `open()` records the page every time; the mount-effect race is accepted and named; entry is now called segment; the close on a pathname change applies in every mode.
- **2026-11-30**: Amended: the virtual store is the owner registry, where owners of every mode count themselves in; the modal host's reads moved beside the app, [MEDR-0011](./0011-reads-outside-the-app-tree.md).
- **2026-12-01**: Amended: a modal host owns its modal's base while it is mounted, so a virtual modal's segment is swept when its host leaves; `close()` clears it before then. The map holds one segment per base, shared by its owners.
- **2026-12-10**: Amended: segments are keyed by slot, the `routingKey` or the page's default slot, [MEDR-0012](./0012-one-default-slot-per-page.md); routes from outside arrive through the hash, [MEDR-0013](./0013-routes-in-the-hash.md).
