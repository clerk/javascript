---
id: 10
title: 'Link to a component’s page with a param of its own'
summary: '?l.user=security lands the owner of /user on security in every mode, as does ?__clerk_link.user=security. The param is removed as the page loads and waits for an owner of its base on that page. Redirects return through useReturnUrl.'
status: superseded
implementation: shipped
implementation_note: 'LinkConsumer in src/routing/link-consumer.tsx, rendered by OwnerRegistryProvider in src/routing/owner-registry.tsx; useReturnUrl in src/routing/use-router.ts.'
date: 2026-11-17
authors:
  - 'Fredrik Höglund <fredrik@clerk.dev>'
tags: [architecture, virtual, modals, redirects]
supersedes: null
superseded_by: 13
---

## TL;DR

A link is a query param named by a link prefix plus the base with dots for slashes, valued as a query-mode segment is. The prefix is the app's, `l` by default, or Clerk's own `__clerk_link`. `?l.user=security` lands the owner of `/user` on `security` and `?l.modal.user=account` opens the profile modal on `account`, whatever mode they route in. One `LinkConsumer` per provider removes every link from the URL as the page loads, holds them, and hands each to the first owner of its base that is on that page, written in that owner's mode. A link wins over the page the owner was on, is used once, and is dropped when the pathname changes. A redirect hands Clerk the URL `useReturnUrl()` builds for the owner's current page.

## Context

The first return was profile-specific: three section models appended `__clerk_mosaic_modal=user-profile/account` to the redirect URL in modal mode, and a component in the provider matched that value and opened the profile modal. [MEDR-0003](./0003-page-state-acts-like-a-url.md) made a modal open exactly while its segment exists, so a return can be a segment written from outside.

Rejected on the way here:

- A return seed under a separate prefix, `r.user=security`, written into the virtual store once at mount. It was virtual-only, and the provider wrote segments for bases nothing owned. The short prefix links have now is not that seed: it names a link like any other, read by the consumer in every mode.
- The query mode's own param, `?.user=security`, consumed by each owner through a hook. It was the first version of this record. A link is a one-time instruction and a query-mode segment is lasting state; spelled alike, the consumer could not tell them apart from the URL, so query owners were an exception, a base owned in two modes was ambiguous, a stale link became a query owner's state, and the name depended on `keyPrefix`. Reading the query string in every owner also put Next's `useSearchParams` in every owner's render, [MEDR-0011](./0011-reads-outside-the-app-tree.md).
- Reading links from the `window` store, once at mount. The modal host is always mounted, so a host `<Link>` to a modal on a client navigation would never land, and outside Chromium a host's `pushState` is seen only through the Navigation API.
- Leaving the param in the URL until its owner consumes it. A link whose owner never mounts would stay in the URL for good, or be removed on a timer or at the next pathname change; each is arbitrary, and a `__clerk_*` param should be visible no longer than necessary.
- Scoping a held link to the time before the user first interacts. Clerk loads asynchronously, so a click while it loads would drop a return. A link names one component, so showing that component on the linked page when it appears later on the same page is what the link asked for.
- Dropping a held link when anything else writes to its base first. No realistic case was found, and it would tie every URL writer to the registry.
- Letting a segment the owner mounts with win over a link. No case was found where the old segment is the right answer; a link in the URL has never been acted on, so it is the newer intent.
- Carrying a modal's open options in the URL. Options are code, such as custom page content; a link falls back to the provider's, as any opening from outside does.
- Only `__clerk_link`. A return URL is the address bar the user comes back to and the URL a shared link previews, and `__clerk_link.modal.user` is long and names Clerk in an app that may not. Clerk's own prefix stays for links a backend generates, which cannot know an app's.
- The bare prefix for the root base, `?l=security`. Hosts use short params such as `r` and `l` for their own purposes; a trailing dot, `l.`, is the root as a slash is.
- A modal host listed by the provider. Only the surfaces the provider mounts would be linkable, and a surface mounted through its own `Host` would hold its link until it was dropped.

## Decision

Links are consumed in one place, the `LinkConsumer`, and only for bases an owner has registered.

- `linkKey(prefix, base)` is the prefix plus the base with dots for slashes; the root base is the prefix and a dot, `l.`. The consumer reads two prefixes, `__clerk_link` and the app's, `keyPrefix.link`, `l` by default. The last pair for a base wins, whichever its prefix.
- A link prefix equal to the query prefix would read every query-mode param as a link and remove it. The provider then warns once and uses only `__clerk_link`.
- `OwnerRegistryProvider` renders the consumer beside its children, inside its own `null` Suspense boundary. It reads the query string through the adapter's `useSearchParams`, or the `window` store, and the pathname through `useHostPathname`.
- When links arrive, the consumer moves them into a held map and removes every link param. A held link is taken by the first owner of its base the registry knows, in a fixed order of modes, `virtual`, `path`, `hash`, `query`, when several modes own one base. A modal host owns its base, in the provider's `modals` mode, for as long as it is mounted, since the modal can open whenever it is; its content counts itself in only while it is open. A virtual link is a registry write; the others are written in their mode's URL form. Removing the params and applying every link that already has an owner is one replace through the adapter, or one `history` write.
- The work runs in a microtask after the commit's effects, so owners mounted in that commit have counted themselves in, through `actions.owners()`, and a parent's mount-time patch of `history` is in place. Two writes in a row could have the second start from an address bar the router has not updated yet.
- Held links are dropped when the pathname changes. A path-mode link that moves the page records where it is heading, and reaching that pathname keeps the other held links. A path-mode owner on a page outside its base drops its link with a warning.
- `useReturnUrl()` returns a builder: `returnUrl()` writes the owner's current route and params, `returnUrl(name, params)` another of its routes, typed like `go` through a type parameter. Both build parts with the owner's table from the scope, so a return to the root is the base, and links are named with the app's prefix. It reads `window.location` when called and returns an absolute URL: a link for a virtual owner, the owner's own URL form otherwise, the page as it is outside a scope. It throws without a `window`; a host that cannot redirect the page uses `__internal_oauthTransport` instead.

## Consequences

- One URL means one thing in every mode. A host links to a component's page without knowing its mode, and a redirect returns to the modal or inline component it left from.
- Only the route comes back. A modal opened by a link has the provider's options; machine state and unsaved input are gone.
- A link applies after the first render. The server renders the owner's own page, and on a static page the consumer runs only on the client.
- A reload before the owner mounts does not bring the link back. A reload is a new arrival, and the link was for the one that happened.
- A component revealed later on the same page opens on its link's page; one that never shows up loses the link at the next pathname change.
- Every param under the app's prefix and a dot is a link, on every page under the provider: `l.ref` is removed as the page loads whether or not anything owns `/ref`. Mosaic owns those names; a host that needs them changes `keyPrefix.link`.
- A base with a dot cannot be linked to: `/a.b` and `/a/b` share a key, and a link reads back as the second.
- Unknown parts go through the owner's table like any segment and show the root. Nothing in a link is ever used as a URL or a destination.
- A redirect started before an upgrade returns with `__clerk_mosaic_modal`, which is no longer read.

## References

- `src/routing/link-consumer.tsx`, `src/routing/owner-registry.tsx`, `src/routing/url-params.ts`, `src/routing/use-router.ts`
- `src/routing/__tests__/link-consumer.test.tsx`, `src/routing/__tests__/location-contract.test.tsx`, `src/routing/__tests__/use-return-url.test.tsx`, `src/features/user-profile/__tests__/user-profile.return.feature.test.tsx`
- [MEDR-0003](./0003-page-state-acts-like-a-url.md), [MEDR-0004](./0004-owner-and-nested-routers.md), [MEDR-0008](./0008-url-carriers.md), [MEDR-0011](./0011-reads-outside-the-app-tree.md)

## Changelog

- **2026-11-17**: Accepted.
- **2026-11-24**: Amended: path mode for modals is gone; a removed link leaves the query string in `URLSearchParams` form and no history state.
- **2026-11-30**: Rewritten before merge: a link has its own `__clerk_link` param, is consumed by one `LinkConsumer` in the provider, is removed as the page loads and held for an owner on that page, and wins over the owner's segment. `useReturnUrl` throws without a `window`.
- **2026-12-01**: Amended before merge: links also take the app's prefix, `keyPrefix.link`, `l` by default, which `useReturnUrl` writes; the root base is the prefix and a dot; a modal host owns its base while mounted, instead of the provider listing its modal bases. Every param under the link prefix is Mosaic's, owned or not.
- **2026-12-02**: Amended before merge: `useReturnUrl()` takes no table and builds with the owner's; `returnUrl()` returns to the owner's current page.
- **2026-12-10**: Superseded by [MEDR-0013](./0013-routes-in-the-hash.md).
