---
id: 4
title: "Let the segment's owner name its root and decide the rest; nested routers never write"
summary: 'useRouterScope is for the one component that owns a segment: it names the root at the base, replaces an unknown segment with it, reports no route while unsettled, and puts its router on the scope. useRouter reads it and never redirects.'
status: accepted
implementation: shipped
implementation_note: 'src/routing/use-router.ts, src/routing/routing-scope.tsx; the profiles render MosaicRoutingScope, and their sections read it through useReturnUrl.'
date: 2026-11-06
authors:
  - 'Fredrik Höglund <fredrik@clerk.dev>'
tags: [api]
supersedes: null
superseded_by: null
---

## TL;DR

The component that owns a segment calls `useRouterScope(routes, { routing, path, routingKey, root })` once and renders the `scope` it returns around its children. `root` is the route that lives at the base: it is matched by the empty segment and `go` writes the empty segment for it, whatever pattern the table gives it, and that pattern is accepted too and canonicalised to the base. Any other segment nothing matches shows the root at once and is replaced with the base, so the dead segment leaves history. `route` is undefined until the URL is final, [MEDR-0014](./0014-wait-for-the-final-url.md), and, when the table depends on data that has not arrived, until the owner passes `ready`. Nothing is written meanwhile, so a segment the table cannot match yet survives. The scope carries the owner's router: its route, params, `go` and table. Children call `useRouter()` and get that route, params and `go`; `useRouter<typeof routes>()` types the names. They have no table and no writes of their own, and never redirect.

## Context

If every router could redirect, two tables under one base would fight. Not-found needs a single decision, and the replace is what keeps legacy's back-button traps out. Page-shaped surfaces all put their first entry at the base, and the profiles also let that entry be named from outside through the modal `page` option, so the root needs both an empty segment and its own name.

Earlier shape: a `notFound` route, which the owner redirected unknown segments to. Two owners on one base with different fallbacks then looped, and three guards were tried: remembering the last redirected-from segment (blocked legitimately recurring segments), detecting an overwritten redirect (only worked at mount), and an ownership registry (correct, but a queue, two contexts and a provider). A redirect fuse replaced them. Naming the root made all of it unnecessary: every owner's fallback is its own base, so two owners of one base write the same thing and cannot loop, and the fuse was removed as untestable. A separate `aliases` map for the root's own segment was folded into `root` for the same reason.

`notFound` came back as an option of the owner, for the combined profile, which sends an unknown page in the organization group to that group's first page. It names another route for a segment nothing matches, so it reopens the loop for two owners of one base whose `notFound` disagree, and a route it names that needs params would be written without them, match nothing and redirect forever. The second is checked: a name whose built parts do not match back to it shows the root, with a warning. The first is left as the configuration error below rather than guarded with a fuse again.

Nested tables: a child called `useRouter(routes)` with a table of its own, matched it against the owner's segment, and got no route for a segment a sibling owned. Nothing in Mosaic used it, and a second table could read the segment differently from its owner; `useReturnUrl` took a table the same way and could build parts the owner read as another page. Removed, so the owner's table is the only reading of a segment.

Not-ready: the combined profile routed while the organization model loaded, and a deep link to an organization page was replaced with the base before the pages existed. Withholding the table at the call site was `main`'s answer; `ready` is the same answer as a routing-layer concept.

## Decision

Two hooks with an opaque scope between them. The owner names its `root`, redirects unknown segments to the base with replace, reports no route while not ready, and puts its router on the scope. Nested routers read the owner's router and navigate with its `go`; they never write on their own and never redirect.

## Consequences

- `route` can be undefined, so every owner renders its `fallback` for that.
- Owners of one slot that fall back to their root cannot loop each other, but the second keeps snapping the first back to its root on every navigation; the owner registry warns that they share the slot, [MEDR-0012](./0012-one-default-slot-per-page.md). Two such owners whose `notFound` send one segment to different routes redirect each other forever.
- An empty table, as when a profile has no pages yet, routes to a placeholder root and writes nothing.
- A child's route names are typed by a type parameter, which trusts that the scope above is that owner's. An owner module can export a typed hook beside its table so the trust lives in one line.
- A child sees the route its owner sees, and `undefined` while the owner is not ready.
- Nesting lands on the scope later: a sub-surface's base is the parent's base plus its segment.

## References

- `src/routing/use-router.ts`, `src/routing/routing-scope.tsx`
- `src/routing/__tests__/use-router.test.tsx`

## Changelog

- **2026-11-06**: Accepted.
- **2026-11-06**: Amended after review: `notFound` and the redirect fuse replaced by `root`; `ready` added.
- **2026-11-12**: Amended: `notFound` as an owner option recorded; a route it names that needs params shows the root with a warning; two owners of one base whose `notFound` disagree can loop.
- **2026-11-17**: Amended: owners of one base in different modes share a link's param.
- **2026-11-30**: Amended: links have a param of their own; one to a base owned in several modes goes to the first in a fixed order.
- **2026-12-01**: Summary shortened to the 240-character limit.
- **2026-12-02**: Amended: the scope carries the owner's router; `useRouter()` and `useReturnUrl()` take no table, and nested tables were removed unused.
- **2026-12-10**: Amended: an owner names its slot with `routingKey`; owners sharing a slot are warned about, [MEDR-0012](./0012-one-default-slot-per-page.md), and the fixed order of modes for links is gone with links.
- **2026-12-16**: Amended: `route` is undefined until the URL is final, for every owner.
