---
id: 7
title: 'Prove mode parity with one contract suite'
summary: 'One test file states what every location mode guarantees to the components above it, parameterised over modes and run in StrictMode. A new mode starts by passing it; inherent differences are declared by name.'
status: accepted
implementation: shipped
implementation_note: 'src/routing/__tests__/location-contract.test.tsx, run for virtual, path, hash and query.'
date: 2026-11-06
authors:
  - 'Fredrik Höglund <fredrik@clerk.dev>'
tags: [testing]
supersedes: null
superseded_by: null
---

## TL;DR

Add a behaviour to the contract suite when it should hold in every mode. Add a mode to the suite before building anything else on it. Declare an inherent difference, such as the pathname holding one entry, in the mode's `excludes` so it is stated rather than discovered.

## Context

The virtual-mode gaps were found one at a time by reviewers tracing lifecycles, and each fix found the hole the previous one missed. Parity between modes cannot be guaranteed by reasoning case by case.

## Decision

The component-visible contract is a parameterised test suite, and it is the definition of parity.

## Consequences

- A divergence between modes is a failing test, not a review finding.
- The suite's "leave" step is what the host navigating away means in each mode: virtual unmounts the owner, a URL mode navigates to another URL and unmounts it. The URL modes declare `parks` and `dropsOnMove`, since the URL keeps a segment until the host navigates; `path` declares `severalBases`; `query` and `hash` declare `rootIsAbsent`, since a page owner on its root has no entry there; `hash` declares `hashIsTheSlot`, since its default slot is the hash a route arrives in. A base names a slot: the pathname under it in path mode, its key in the others, the empty base for the default slot. A route arriving in the hash's default slot runs in every mode, [MEDR-0013](./0013-routes-in-the-hash.md). What the suite does not cover is a write through an adapter, which the location tests cover on their own.
- The suite found two of the bugs it exists for: a park that also ran on navigation restored a segment cleared from outside, and a park not tied to its location carried a page to a new base. Both cases are in it now.
- The parked-and-resumed case needs React 19.2's `Activity` and is a todo until a React 19 test project exists.
- The profile feature tests stay where they are: they test the profiles, not the location.

## References

- `src/routing/__tests__/location-contract.test.tsx`
- [MEDR-0003](./0003-page-state-acts-like-a-url.md)

## Changelog

- **2026-11-06**: Accepted.
- **2026-11-06**: Amended after review: outside-clear, base-change and two-owner cases added.
- **2026-11-11**: Amended when the URL modes joined the suite: leave per mode, declared differences.
- **2026-11-24**: Amended: `slashInPart` is gone, a part may contain a slash in every mode; `query` declares `linkIsEntry`.
- **2026-11-30**: Amended: `linkIsEntry` is gone with links' own param.
- **2026-12-10**: Amended: a part cannot hold a slash in any mode, [MEDR-0012](./0012-one-default-slot-per-page.md); every mode refuses one.
- **2026-12-10**: Amended: a base names a slot, MEDR-0012; `rootIsAbsent` and `hashIsTheSlot` declared; routes in the hash replace links.
