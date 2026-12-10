---
id: 12
title: 'Give each page one default slot, and every other routed component a routingKey'
summary: 'A routed component keeps its route in the page’s default slot unless it has a routingKey: the pathname under path, #/step, or ?route=/step. Keyed ones use #key=/step or ?key=/step. Values start with /, written by Mosaic’s own pair writer.'
status: accepted
implementation: shipped
implementation_note: 'src/routing/slot.ts, src/routing/url-location.ts, src/routing/url-params.ts, src/routing/owner-registry.tsx, src/routing/use-mosaic-location.ts and src/routing/window-location.ts.'
date: 2026-12-10
authors:
  - 'Fredrik Höglund <fredrik@clerk.dev>'
tags: [architecture, path, hash, query, virtual, modals]
supersedes: 8
superseded_by: null
---

## TL;DR

A page has one default slot, and the routed component without a `routingKey` keeps its route there: the pathname under `path` in path routing, the hash as `#/security` in hash routing, the query string as `?route=/security` in query routing, and nothing in virtual routing, whose returns come back through the hash's default slot. Every other routed component on the page has a `routingKey` and keeps its route under it, `#user=/security` or `?user=/security`. A value starts with `/` and holds the parts, each encoded, joined with `/`. A page owner on its root has no entry; a modal on its root has `key=/`, since the entry being there is what keeps it open. Mosaic reads and writes only its own pairs and leaves every other byte of the query string and the hash as the host wrote it. Two components in one slot log a warning that names both. A URL location is still derived from the host URL and writes it back at once, as [MEDR-0008](./0008-url-carriers.md) decided; those parts are restated below.

## Context

[MEDR-0008](./0008-url-carriers.md) gave every component one param per base in the hash and the query string, `.user=security`, named by an optional `keyPrefix`. Two things broke that model.

- Clerk's URL builders, the legacy components, Google One Tap and the server's redirects address sign-in and sign-up as `signUpUrl#/continue?redirect_url=…`. clerk-js loads into apps pinned to older SDKs, so that format cannot change in a minor, and older versions keep producing it. It names no component, so it can only mean the component that owns the page. A base-keyed param had nothing for it to land in, and `?l.sign-up=continue` was a second format for the same thing.
- A component’s base was configurable, so a caller that knew only `signUpUrl` could not know where its route lived.

Legacy had one routed component per page: public routing was only `path` or `hash`, and each took the whole pathname or the whole hash. That is the common case, and the URL users see should look like it there, `/sign-in#/continue`, not `/sign-in#sign-in=/continue`. Several routed components on one page is the rare case, and keys are acceptable there.

Rejected on the way here:

- Keys per component kind, `?sign-up=/continue&user-profile=/security`, in every URL. A page with one component still names it, and every URL Clerk builds would have to change.
- A primary owner found by matching the pathname against `signInUrl` or a page declaration. It needed page declarations and URL comparison, with relative and absolute URLs, the Account Portal's origin, Next's `basePath` and trailing slashes, and it only covered kinds that have a URL in Clerk's settings.
- The keyless component decided by counting what is mounted. A `UserButton`'s profile modal would make the page's component keyed while the modal is open, a server render cannot know what will mount, and a copied URL would change meaning when a second component mounts.
- Default keys per kind: sign-in, sign-up and waitlist in the default slot, every other kind under its own name. It hid the rule in which kinds are special and gave every profile a longer URL, `#user-profile=/security`. A page with two virtual profiles, which this record makes warn, was never possible in legacy, where public routing had no virtual mode and two hash-mode profiles fought over the hash.
- Kept from MEDR-0008's rejected list, now taken: a raw pair writer. MEDR-0008 dropped it because a host stack that re-serialises the query string turned `organization/general` into `organization%2Fgeneral`. A value that starts with `/` is recognisable in either form, so a value whose slashes were all encoded, `%2Forganization%2Fgeneral`, is read too. Writing raw pairs keeps the host's own params byte for byte, where `URLSearchParams` rewrote `x%20y` as `x+y` and a bare `flag` as `flag=`, and it lets a value keep its slashes, `?route=/billing/plans`. What a host’s re-serialisation still costs: a slash inside a part comes back as two parts, and a space in a part comes back as a plus sign.

## Decision

The location reads and writes the slot its component resolves to.

- `resolveSlot` in `src/routing/slot.ts` turns `routing`, `path`, `routingKey` and whether the component is a modal into a slot. In path routing the slot is the default one and `path` is its base; a `routingKey` there does nothing and warns. In the other modes `path` does nothing and warns, and the slot is the key or, without one, the default. A key starts with a letter or digit and holds only letters, digits, `-` and `_`; it cannot be a param Clerk's own URLs carry (`redirect_url`, the force and fallback redirect URLs, the initial values, anything starting with `__clerk_`) or the provider's `queryParam`. A key that breaks a rule warns and is ignored.
- The query string's default slot is named by `routing.queryParam`, `route` by default, under the same rules.
- The hash is URL-shaped: a path for the default slot, then `?` and the keyed pairs, `#/security?billing=/plans`, or only the pairs, `#billing=/plans`. A hash that is neither, an anchor, has no slots; a write keeps it as a bare entry, `#/security?top`, so it comes back as `#top` once Mosaic's entries are gone. An empty part in the hash's path reads as none, `#//tasks` as `/tasks`.
- `readPair` and `writePair` in `src/routing/url-params.ts` find a pair by its exact raw name. A write replaces the pair in place, removes repeats of it and leaves every other pair as written; reading takes the last. A value that does not start with `/`, or with an encoded slash, is not Mosaic's, so `?route=account/login` belongs to the host.
- A page owner's root removes its entry. A modal's root writes `key=/`. A modal's content routes in the modal's slot; it finds out it is in a modal from the `ModalSlotContext` its host renders around it, so no internal prop reaches a public component.
- The owner registry counts every owner in with its slot, mode, base and whether it is a modal or a modal's host. After each commit it warns when two owners share a slot, naming both. A modal host and the content it renders count as one. A path-mode owner holds the default slot, so a path-mode component and a hash-mode one without a key warn too. Virtual segments are keyed by slot.
- The provider's `routing.modalKeys` renames a modal's key; the defaults are `profile`, `user-profile` and `organization-profile`, from the surface's `key`. A modal never takes the default slot.

Carried over from MEDR-0008 unchanged, so this record holds them now:

- A URL location is derived. Each render reads the one field its mode owns, through the adapter's hook where it has one, [MEDR-0009](./0009-router-adapter.md), and from the `window` store otherwise; the server renders no segment. A `SegmentCodec` spells the slot in its field and holds nothing.
- A write composes from where it lands: the address bar, or the adapter's `readUrl`, never the hooks as last rendered. A `window` write carries no history state, and one asked for before the page has settled is parked until a microtask after the first commit.
- `own` only counts the owner in; the URL outlives the component by itself. `clear` replaces. A modal opens with a push and closes with a replace.
- The pathname refuses `.` and `..` parts, compares its base part by part on the decoded form, and reads one trailing slash as the same pathname. A value refuses an empty part.
- The mode is fixed on the first render; a component changes mode by remounting.
- Without a `window` the store reads, writes and subscribes to nothing, and a URL mode needs an adapter that is the location.

## Consequences

- A page with one routed component looks as it did in legacy: `/user/security`, `/user#/security`, `/user?route=/security`. A second component on the page needs a `routingKey`, and the warning says so.
- `#/step` is both the default slot of a hash-mode component and the address Clerk uses from outside, so a link Clerk builds needs no translation in hash routing. [MEDR-0013](./0013-routes-in-the-hash.md) carries it into the other modes.
- A host that routes with the hash is the page's default owner. Mosaic cannot see it, so nothing warns: every Mosaic component on such a page needs a `routingKey`, and hash routing is not for it. A keyed entry can sit in the query part of the host’s hash, `#/home?billing=/plans`, which many hash routers tolerate as their own query; that is not promised.
- `path` is required in path routing. A profile or sign-up without one warns and falls back to its old default, `/user`, `/organization` or `/sign-up`.
- URLs in the old shape, `.user=security` and `.modal.user=security`, are not read. A bookmark or a return in flight across the upgrade opens on the first page.
- The contract suite names a slot by a base: the pathname under it in path mode, its key otherwise, the empty base for the default slot. Query and hash declare `rootIsAbsent`, and hash declares `hashIsTheSlot`.

## References

- `src/routing/slot.ts`, `src/routing/url-location.ts`, `src/routing/url-params.ts`, `src/routing/owner-registry.tsx`, `src/routing/use-mosaic-location.ts`, `src/modals/modal-host.tsx`
- `src/routing/__tests__/url-location.test.tsx`, `src/routing/__tests__/url-params.test.ts`, `src/routing/__tests__/location-contract.test.tsx`, `src/routing/__tests__/use-router.test.tsx`
- [MEDR-0003](./0003-page-state-acts-like-a-url.md), [MEDR-0008](./0008-url-carriers.md), [MEDR-0009](./0009-router-adapter.md), [MEDR-0013](./0013-routes-in-the-hash.md)

## Changelog

- **2026-12-10**: Accepted. Supersedes MEDR-0008; the parts of it that still hold are carried over in the Decision.
