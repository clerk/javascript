---
id: 13
title: 'Address a component from outside through the hash'
summary: '#/step?params opens the component in the page’s default slot in every mode, #key=/step a keyed virtual one. A route waits in the hash for its owner, then moves to where the owner keeps it; Clerk’s params move to the query.'
status: accepted
implementation: shipped
implementation_note: 'LinkConsumer in src/routing/link-consumer.tsx, rendered by OwnerRegistryProvider in src/routing/owner-registry.tsx; useReturnUrl in src/routing/use-router.ts.'
date: 2026-12-10
authors:
  - 'Fredrik Höglund <fredrik@clerk.dev>'
tags: [architecture, virtual, modals, redirects, legacy]
supersedes: 10
superseded_by: null
---

## TL;DR

The hash addresses a component from outside. `#/continue?redirect_url=…`, the format Clerk's URL builders and the legacy components already write, opens the component in the page's default slot, [MEDR-0012](./0012-one-default-slot-per-page.md), on `continue`, in every routing mode. `#user=/security` opens the component keyed `user` when it routes in memory, and `#modal.user-profile=/` opens the profile modal. One `LinkConsumer` per provider hands each route to its owner once the owner is on the page, in one replace: under its base in path routing, into its param in query routing, into the registry in virtual routing; a hash-mode owner reads it where it is. Clerk's params in the hash, `redirect_url` and the like, move into the query string with the default slot's route; the host's own pairs stay in the hash. Those params belong to the page: without a route, `#/?redirect_url=…`, they move for any component that uses the URL. A route stays in the hash until its owner mounts. Components wait for all of this before they render, [MEDR-0014](./0014-wait-for-the-final-url.md). `useReturnUrl()` builds a return in the owner's own form, and through the hash for a virtual owner.

## Context

[MEDR-0010](./0010-links.md) gave links a param of their own, `?l.user=security` and `?__clerk_link.user=security`, removed as the page loaded. That was a second format beside the one Clerk already sends to sign-in and sign-up, `signUpUrl#/continue`, which the legacy components, Google One Tap, `redirectToSignUp()` and the redirect callbacks produce and which clerk-js cannot change in a minor. Legacy's path router merged that fragment into the pathname on mount (`mergeFragmentIntoUrl`), and its hash router read it as its own URL. Taking the same format as Mosaic's own address removes the second one, keeps Clerk's builders unchanged, and keeps `__clerk_link` out of the app's URLs.

Reversed from MEDR-0010's rejected list:

- Leaving the route in the URL until its owner consumes it. MEDR-0010 removed its own param at once because it was Mosaic's alone. The hash may be the host's, and `#/home` on a page with no default owner is the host's route, so the hash is only changed once an owner takes something from it. A route whose owner never mounts stays in the hash, where a host that routes with the hash would want it.

Rejected on the way here:

- A new link format clerk-js would build for Mosaic targets, behind an option or a page declaration. Producers that only know `signInUrl` cannot know a component's mode, older clerk-js keeps producing `#/`, and it would be a second format to explain.
- Moving every pair in the hash that is not a slot into the query string. A host's own hash params, such as a tab or an anchor's settings, would end up in its query string.
- Moving the hash's route only into a path-mode owner, as a sign-up-specific step. Every mode needs the same arrival, and sign-in and the profiles get it for free in the routing layer.
- Letting a virtual or query-mode owner take any route, known or not. A host that routes with the hash lost its own, `#/settings`, to a profile that has no such page, and a Mosaic sign-up beside the legacy `<SignIn />` took its `#/factor-one`.
- Leaving Clerk's params in the hash, or keeping them in memory, when `routing` is `hash` or `virtual`, so that nothing goes in a part of the URL the app did not pick. The hash is how links get in, and one place turns them into an ordinary URL: `routing` decides where the route goes, and params go in the query string, where params live on the web and where path routing and legacy's path router already put them. Anything else would spread the link format into every read, and a link format that a server can read would have its params in the query string too.
- Carrying a modal's open options in the URL. Options are code; a return falls back to the provider's.

## Decision

Routes in the hash are handed over in one place, the `LinkConsumer`.

- `OwnerRegistryProvider` renders the consumer beside its children, in its own `null` Suspense boundary. It reads the hash through the adapter's `useHash`, once the page has hydrated, or the `window` store, and the pathname through `useHostPathname`.
- In a microtask after each commit in which the hash, the pathname, the owners or the components waiting for the URL changed, it builds one write from the address bar, or `readUrl`. The default slot's route goes to the owner of the default slot: a path-mode owner whose base the pathname is under, the deepest when several are; else a hash-mode owner; else the first virtual or query-mode owner that has the route, which it answers through `hasRoute`. An owner that does not know its routes yet, `ready: false`, has none for now and is asked again when it does. A path-mode owner takes any route, since the page is its own: a step Mosaic does not have yet still brings its `redirect_url`. `#/` alone is left, as a host's home route, unless the owner is in path mode: the page is its own, every route in the hash counts from its base, and `#/` is its first page. Legacy's path router adds the hash to the pathname as it is, so there `#/` on `/user/security` stayed on it and `#/members` went to `/user/security/members`. Its parts are written under the base, into the query param, or into the registry, and leave the hash; a hash-mode owner keeps them. Keyed routes go to virtual owners with that key, a modal host included, and leave the hash. Keyed routes for owners in other modes are left alone: their returns are already in their own form.
- With the default slot's route, Clerk's params in the hash move into the query string, replacing a pair of the same name in place: `redirect_url`, the force and fallback redirect URLs, the initial values, and `__clerk_*`. They move when the route moved, or when the owner is in hash mode and reads the route where it is. With no owner for it, `#/` and Clerk's params move when any component that uses the URL is on the page, with or without a `routingKey`. That is how a hash is told apart from a host's: one with a route nobody owns, `#/login?redirect_url=…`, may be the host's and is left whole. Every other pair is the host's or a slot and stays in the hash. Relative redirect URLs exist, `setActive({ redirectUrl: '/dashboard' })` puts one in a task URL's hash, so the name decides, not the value. A bare entry, an anchor, stays in the hash.
- A route the owner's codec refuses, one that would leave a path owner's base or holds an empty part, does not move, and Clerk's params stay in the hash with it. A key repeated in the hash moves once, with its last value.
- Nothing is written when nothing moved. While a host router has not applied a move yet the same hash is not handled again, so what the user did in the meantime stands.
- What is not taken stays as written, the host's own path in the hash with its slashes included.
- A route stays while the default slot has no owner, so the hash is the host's until then. Once the write has reached the URL, or there was nothing to write, the consumer tells the components that wait. A route is applied once: the write takes it out, or a hash-mode owner reads it as its own state.
- `useReturnUrl()` returns a builder: `returnUrl()` writes the owner's current route and params, `returnUrl(name, params)` another of its routes, with the owner's table from the scope. It reads `window.location` when called and returns an absolute URL in the owner's own form: the pathname, its query param, its hash slot, and for a virtual owner the hash slot a hash owner with its key would use. A return to a page owner's root writes no entry. With a `query` to bring back, a path owner's return takes it as the whole query string, and every other return sets it on the page's, without the page's `__clerk_*` params. It throws without a `window`.

## Consequences

- One address works in every mode, and it is the one Clerk already builds. A host links into a component's page with `#/step`; a redirect returns to the modal or inline component it left from.
- A route arrives after the first commit, and the server never sees the hash. A component renders its `fallback` until then, so it neither shows its root first nor reads a query that is about to change, [MEDR-0014](./0014-wait-for-the-final-url.md).
- A component with a `routingKey` alone on a page does not get params that came with a route, `#/continue?redirect_url=…`, since nothing owns that route.
- A host that routes with the hash keeps its routes, unless one has the name of a page of a Mosaic component in the default slot, `#/security`. Its components take a `routingKey` to rule that out, and hash routing is not for it.
- A route whose owner never mounts stays in the hash, and so does one its owner refuses, with its `redirect_url`.
- Only the route comes back. A modal opened from the hash has the provider's options; machine state and unsaved input are gone.
- `?l.*` and `?__clerk_link.*` are no longer read. A return started before the upgrade opens on the first page.

## References

- `src/routing/link-consumer.tsx`, `src/routing/owner-registry.tsx`, `src/routing/url-params.ts`, `src/routing/use-router.ts`
- `src/routing/__tests__/link-consumer.test.tsx`, `src/routing/__tests__/location-contract.test.tsx`, `src/routing/__tests__/use-return-url.test.tsx`, `src/features/user-profile/__tests__/user-profile.return.feature.test.tsx`, `src/features/sign-up/__tests__/sign-up.routing.feature.test.tsx`
- `mergeFragmentIntoUrl` in `packages/shared/src/internal/clerk-js/url.ts`, `buildRedirectUrl` in `packages/ui/src/common/redirects.ts`
- [MEDR-0003](./0003-page-state-acts-like-a-url.md), [MEDR-0010](./0010-links.md), [MEDR-0011](./0011-reads-outside-the-app-tree.md), [MEDR-0012](./0012-one-default-slot-per-page.md), [MEDR-0014](./0014-wait-for-the-final-url.md)

## Changelog

- **2026-12-10**: Accepted. Supersedes MEDR-0010.
- **2026-12-16**: Amended: Clerk's params belong to the page and move without a route too; components wait for the move.
- **2026-12-17**: Amended: a virtual or query-mode owner only takes a route it has; why params go in the query string in every mode; `#/` is the first page in path mode.
