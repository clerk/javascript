---
id: 14
title: 'Render nothing but the fallback until the URL is final'
summary: 'A component that uses the URL renders only its fallback until what the hash holds has moved and the host has rendered it. useRouterScope reports no route before then; a component without routes asks useUrlReady, then reads useSearchParams.'
status: accepted
implementation: shipped
implementation_note: 'src/routing/use-url.ts and src/routing/use-router.ts wait; LinkConsumer in src/routing/link-consumer.tsx hands over. SignIn, SignUp, the profiles and Waitlist use it. Models that read the query through useMosaicRouter().getSearchParams() have not moved to useSearchParams, and the email link status in user-profile-email-section.model.ts reads the window because it runs above the wait.'
date: 2026-12-16
authors:
  - 'Fredrik Höglund <fredrik@clerk.dev>'
tags: [architecture, redirects, ssr, adapter]
supersedes: null
superseded_by: null
---

## TL;DR

What to render depends on a hash the server cannot see and that Mosaic is about to change, [MEDR-0013](./0013-routes-in-the-hash.md), so a component that uses the URL waits until that is done. With routes, call `useRouterScope` and render the `fallback` while `route` is undefined. Without routes, call `useUrlReady()` and render the `fallback` while it is false. Read params with `useSearchParams()`, in a component that only renders after the wait. It is live and keeps nothing; a component that wants the value it arrived with copies it.

## Context

MEDR-0013 moved what the hash held after the first commit. Until then a component showed its first page, for a frame or longer, and its effects ran for a page nobody asked for. A component that copied the query as it mounted missed what the move brought in: sign-up lost an invitation's ticket and the prefilled fields. The same copy was wrong after a client navigation in Next, which updates the address bar after it has rendered the new page.

Legacy waits too: its path router renders nothing until it has merged the hash into the URL.

Nothing is lost on the server today. Every component that uses the URL already renders its `fallback` until Clerk has loaded, which is in the browser.

Rejected:

- A query reader that merges the hash's params into the query, so that it returns the same before and after the move. It puts the rules for the hash in two places, has to be able to say "not known yet", and does nothing for routes.
- A hook that reads the URL once and keeps it. Whether a value is kept is the component's decision, and one that is kept by default goes wrong when the component remounts.
- Moving Clerk's params whenever the provider is mounted. The provider wraps the whole app, the names are common ones such as `username`, and a host that routes with the hash may use them in a hash of its own.
- Making `Waitlist` a routed component so that its params move. It has no routes, so a `routingKey` prop and a warning about sharing a route would make no sense to its user.
- Reading the hash while rendering, instead of in a layout effect. Next changes the address bar in an insertion effect, after the new page has rendered, so a client navigation to a link would find no link and show the first page.
- Handing over inside a React transition, to land with a host that moves its pathname in one. React holds it back for as long as any other transition on the page is suspended.
- Comparing the adapter's query with the address bar for every component. An adapter may return a query of its own shape, and each mount would then wait out the limit.

## Decision

Waiting is each component's own, and the provider tells it when the hash has been dealt with.

- `useUrlWait` in `src/routing/use-url.ts` is the wait, behind `useRouterScope` and `useUrlReady`. In a layout effect it looks at the hash. With nothing there for the component it is ready at once, before the browser paints.
- A hash holds something for a component when it carries a route for its slot that the component has or may turn out to have, or Clerk's params beside a route, `#/…?redirect_url=…`. Clerk's params belong to the page, so every component waits for them.
- Otherwise it waits for the `LinkConsumer`, which hands over once the hash has changed, and a routed component then also until the segment it renders is the one in the URL, `hasRendered` on its location. A host router that moves its hooks later than the address bar is covered by that.
- Each component stops waiting a second after it knows its routes, whatever went wrong: a router that never applies the change or throws, a read that stays suspended. It then renders from the URL as it is.
- Once ready a component stays ready. A link followed while it is mounted moves as any navigation does.
- `useSearchParams()` returns the whole query. Its value is the address bar's, or `readUrl`'s, and the adapter's `useSearchParams` is called so that the host's navigations re-render it. The address bar is never behind the host once a component is ready, while the hook can be: Next's returns an empty query until the Pages Router is ready. Outside production it throws while nothing on the page has finished waiting.

## Consequences

- A component never shows a page it is about to leave, and reads the final URL the first time.
- The server renders the `fallback` in every mode, `path` and `query` included. If components come to render more than that on the server, they can render their page there and switch on the client only for an arrival through the hash, which the server cannot know about.
- `route` can be undefined, so every owner handles it.
- The error from `useSearchParams` finds a component that forgot to wait only when nothing else on the page has waited before it.
- `SignUp` copies its ticket and initial values as it mounts. The ticket has to last the flow, and values for fields it does not show are sent on submit, after the host may have dropped the query.
- Under a statically rendered Next route, `SignUp` and `Waitlist` call `useSearchParams` without needing a boundary, since they never get that far on the server.

## References

- `src/routing/use-url.ts`, `src/routing/use-router.ts`, `src/routing/link-consumer.tsx`, `src/routing/use-mosaic-location.ts`, `src/features/waitlist/waitlist.tsx`, `src/features/sign-up/sign-up.tsx`
- `src/routing/__tests__/use-url.test.tsx`, `src/routing/__tests__/link-consumer.test.tsx`, `src/features/sign-up/__tests__/sign-up.invitations.feature.test.tsx`, `src/features/waitlist/__tests__/waitlist.feature.test.tsx`
- `convertHashToPath` in `packages/ui/src/router/PathRouter.tsx`
- [MEDR-0009](./0009-router-adapter.md), [MEDR-0011](./0011-reads-outside-the-app-tree.md), [MEDR-0013](./0013-routes-in-the-hash.md)

## Changelog

- **2026-12-16**: Accepted.
- **2026-12-17**: Amended: why the hash is read in a layout effect.
