---
id: 11
title: 'Keep routing reads out of the tree the provider wraps'
summary: 'Nothing that wraps the app calls an adapter read hook. Mosaic’s own reads, for links and modals, render beside the app in their own null Suspense boundaries; a component reads its own field as it renders.'
status: accepted
implementation: shipped
implementation_note: 'src/modals/modal-host.tsx (ModalSurfaceHost, ModalSurfaceRoute), src/routing/link-consumer.tsx, useMosaicLocation in src/routing/use-mosaic-location.ts.'
date: 2026-11-30
authors:
  - 'Fredrik Höglund <fredrik@clerk.dev>'
tags: [architecture, ssr, nextjs, modals]
supersedes: null
superseded_by: null
---

## TL;DR

`MosaicProvider` and everything it puts around the app call no adapter read hook. Mosaic's own reads, the `LinkConsumer` and one `ModalSurfaceRoute` per modal surface, render beside the app inside their own `<Suspense fallback={null}>`. What the app reaches, a modal's handle, only writes: a location reads nothing until its `useSegmentParts` is called, and `ModalSurfaceHost` passes its location to `ModalSurfaceRoute`, which calls it. A component reads the one field its mode owns as it renders, and a host that statically renders a page with one needs its own boundary where its framework asks for one.

## Context

Under Next.js App Router, checked against 15.5 and 16.4:

- In a static prerender, `useSearchParams` in a client component bails out to client rendering up to the nearest Suspense boundary; the fallback is in the HTML and the subtree renders only in the browser. With no boundary, `next build` fails. The route stays static. In `next dev` none of this happens, so it shows only at build.
- Under Cache Components the read is a hole: client-only when nothing else on the route reads request data, rendered at request time with the real params when something does. With no boundary the build fails.
- `usePathname` never bails out in a plain static or dynamic render, but under Cache Components it needs a boundary on any dynamic segment, `generateStaticParams` or not. `@clerk/nextjs` removed it from its navigation hook for that reason in #7989.
- Under the Pages Router, `useSearchParams` returns an empty `URLSearchParams` until the router is ready.

The modal host wrapped the app and read the pathname in every `modals` mode, and the query string in `'query'`. Under Next that sent every statically rendered page to client rendering or failed the build, and failed it on every dynamic segment under Cache Components whatever the mode. Every owner's link read did the same for its own subtree.

Rejected:

- Reading only from the `window` store. It sees a host's own `pushState` only through the Navigation API, and integrating with the framework's router is the point of the adapter.
- Asking users to wrap the app. Mosaic's reads are its own concern, and nothing tells a user which components read.
- A boundary of Mosaic's around the app, which would blank it while a read waited.
- Deciding a loading story for components now. Whether Mosaic renders boundaries of its own around components, and how a host folds their loading into its own, is open; components read through the adapter so that either answer stays possible.
- Keeping `isOpen` on the modal handle. It is derived from the read, so the handle could only get it by syncing state up from the boundary.

## Decision

A read that serves Mosaic itself sits in a boundary of its own beside the app; a read that serves a component is that component's, in its own render.

- `ModalSurfaceHost` wraps the app. It provides the handle, `open`, `close` and `preload`, and holds the last `open()` request, `{ options, portal }` or none. `open()` stores a new request object and writes the segment, `close()` clears both. It renders `{children}` and then `ModalSurfaceRoute` in a `null` boundary.
- `ModalSurfaceRoute` reads the segment and the host pathname, tells the opening and closing edges apart, closes the modal through the handle's `close()` when the pathname changes, and renders the dialog. It remembers the request it took; a request it has not taken gives the content its options, any other opening starts with none. What the content shows is its own state, so it survives the exit transition.
- The outer boundary is for the open and closed read only. A suspension inside a modal's content needs a boundary of its own, which may become public API.
- The `LinkConsumer` of [MEDR-0013](./0013-routes-in-the-hash.md) is a component for the same reason, rendered once per provider. It reads the hash and the pathname.

## Consequences

- A statically rendered page stays static, and its HTML carries an empty boundary for the consumer and for each modal surface. They render on the client, or at request time on a route that reads request data, where they render nothing.
- A query-mode component on a static page needs a boundary above it, and a path-mode component under Cache Components on a dynamic segment does too. The guide says so.
- A modal or a route from the hash appears after hydration, as a dialog always did.
- The modal handle has no `isOpen`. A hook that reads it, and so suspends where it is used, can be added if something needs it.
- An `open()` made outside an event, in the same tick as a navigation the modal sees first, is lost: the modal closes on the pathname change before it takes the request.
- `src/modals/use-modal.test.tsx` renders the app with an adapter whose reads all suspend, in every `modals` mode, and expects the app to show.

## References

- `src/modals/modal-host.tsx`, `src/routing/link-consumer.tsx`, `src/routing/use-mosaic-location.ts`, `packages/swingset/src/lib/mosaic-next-router-adapter.ts`
- `src/modals/use-modal.test.tsx`, `src/routing/__tests__/url-location.test.tsx`
- [MEDR-0003](./0003-page-state-acts-like-a-url.md), [MEDR-0009](./0009-router-adapter.md), [MEDR-0013](./0013-routes-in-the-hash.md)

## Changelog

- **2026-11-30**: Accepted.
- **2026-12-10**: Amended: the `LinkConsumer` hands over routes in the hash, MEDR-0013.
- **2026-12-17**: Amended: the modal host and its route share one location, so there is no separate writer.
