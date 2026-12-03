# Routing

How a Mosaic component keeps its place in the page's location, and how a host or a modal puts it there. The reasoning is in the [decision records](edrs/README.md); this guide is about using what they decided.

## The model

A component owns one segment of the location: a base, `/user` for the user profile by default, and the parts under it, `security` for its Security page. `/user/security` and `?.user=security` are the same segment spelled in two modes. Which page is open is the location's to say: the component reads its segment, derives a route from it, and navigates by writing new parts. It holds no routing state of its own, so Back, reload and deep links work by construction rather than by handling.

Where the segment lives is the component's `routing`:

- `virtual` keeps it in memory, in `MosaicProvider`, and the browser URL does not change. The default.
- `path` keeps it in the pathname under `path`, `/user/security`, as the legacy components do.
- `hash` and `query` keep it in one param per component, `#.user=security` or `?.user=security`.

The same component code runs in every mode. The host, not the component, decides where its segment lives.

## URL modes

- In `path` mode `path` is where the component is mounted, so a host with a catch-all route at `/account/[[...page]]` passes `path='/account'`. One component per page can use the pathname; a second one takes another mode.
- In `hash` and `query` mode the param's name is the component's base with dots for slashes and a leading dot, `.user`, `.modal.user`, so it never collides with the host's own params. `routing={{ keyPrefix: { query: 'clerk' } }}` puts a prefix in front, `clerk.user`; there is none by default. A prefix cannot contain a dot, since the first dot ends it; Mosaic warns and ignores one that does. Letters, digits, `-` and `_` stay readable in the URL, anything else is percent-encoded. The value is the segment, so `?.user=billing%2Fstatement%2Fst_1` is the statement page. The host's other params are kept; a Mosaic write spells the query string the way `URLSearchParams` does, so `x%20y` becomes `x+y` and a bare `flag` becomes `flag=`.
- In `hash` mode the fragment is Mosaic's. A host anchor such as `#top` stops scrolling once a param sits beside it, and clicking one resets the component.
- A navigation pushes a history entry; a correction to the first page and a modal closing replace. Back moves through a component's pages. Reloading or sharing the URL opens the page it names.
- `routing` is fixed when the component mounts; a changed prop warns and is ignored. The profiles remount themselves on their first page when their prop changes.
- Without an adapter the URL modes read and write `window.location`. The server renders the first page and the client corrects it after hydration. A host router that is not given `push` and `replace` does not see Mosaic's history entries in its blockers or scroll restoration.
- Where there is no `window` at all, as in a native app, virtual mode works as it is and the URL modes need an adapter that is the location: the hooks, `readUrl`, `push` and `replace`.

### The host router

Hand `MosaicProvider` an adapter so a Mosaic navigation and the host's page change in the same commit, and so the host's own navigations reach the component:

```tsx
<MosaicProvider routing={{ adapter: nextRouterAdapter }}>
```

A `RouterAdapter` is a plain object of optional members: `usePathname` and `useHash` are hooks returning that part of the URL as `window.location` has it, `useSearchParams` returns the query string or a `URLSearchParams`, `push` and `replace` navigate the host router to a full URL, and `readUrl` returns the router's current location for a write to start from. Each one the adapter does not have falls back to `window`. The whole adapter is taken from the first render under the provider, so build it once, outside render.

A component in `path` mode calls `usePathname`, in `query` mode `useSearchParams`, and in `hash` mode `useHash`, since each reads only the field it owns. Next has no `useHash`, so there hash mode reads `window`. A write composes from the address bar plus the component's change, whoever performs it. A router whose location is not the address bar, a memory router, provides `readUrl` with `push` and `replace`, and a write composes from that instead.

Under Next.js App Router, copy `packages/swingset/src/lib/mosaic-next-router-adapter.ts`: `usePathname` and `useSearchParams` from `next/navigation`, nothing else. Leave out `push` and `replace`; Mosaic writes `window.history` and Next picks the change up without the server round trip `router.push` would make. Three things to know:

- A component in `query` mode calls `useSearchParams`, so a statically rendered route that hosts one needs a `Suspense` boundary above it or `next build` fails, as it does for any component that calls that hook. Under Cache Components a component in `path` mode on a dynamic segment needs one too, for `usePathname`. `MosaicProvider` itself needs none: its own reads, for links and modals, sit in boundaries of their own.
- Under a `basePath`, hash and query need nothing. Path mode needs the base path in both places Next leaves it out: `usePathname: () => basePath + usePathname()` in the adapter and `path={basePath + '/account'}` on the component.
- With `trailingSlash` on, a URL Mosaic wrote gets one redirect when it is loaded. A write itself makes no request.

Routers that keep their own copy of the location, React Router and TanStack among them, need `push` and `replace` as well as the reads, or they may not see a step Mosaic wrote to `window.history`.

## Own a segment

The component that owns a segment calls `useRouterScope` with a route table and the location options. Names are what the component uses; patterns are what the segment looks like.

```tsx
const routes = {
  account: '',
  security: 'security',
  statement: 'billing/statement/:statementId',
} as const;

const { route, params, go, scope } = useRouterScope(routes, { routing: 'virtual', path, root: 'account' });
```

- `root` is the route that lives at the base. `go(root)` writes the segment with no parts, and parts nothing matches show the root and are corrected to the base.
- `notFound(parts)` may name the route unknown parts go to instead of the root, as the combined profile does for an unknown organization page.
- `route` is a name from the table and never undefined. If the table depends on data that has not arrived, pass `ready: false` until it has; `route` is then `undefined` and nothing is written, so parts the table cannot match yet are kept.
- `go('statement', { statementId })` writes the parts for a name. Param types come from the pattern. There is no way to navigate to a URL from here; anything outside the segment is an exit through `clerk-js`.
- A pattern literal is written decoded, `api keys` not `api%20keys`; `:name` captures a part, `:name?` may be absent. The pattern `''` is the base itself. A part may contain any character, including a slash.
- Render `<MosaicRoutingScope scope={scope}>` around children that route inside the segment. They call `useRouter()` and get the owner's `route`, `params` and `go`, never redirecting on their own. `useRouter<typeof routes>()` types the names; an owner module can export that as a hook beside its table.

One owner per base on a page. Two owners of one base keep correcting each other; give one of them another `path`.

## Profiles

`UserProfile`, `OrganizationProfile` and `Profile` route their pages through one table built from the page ids: the first page in navigation order is the root with no parts, every other page has the parts legacy used, `api-keys` for `apiKeys`, a custom page's `path` for a custom page, and `organization/...` for the organization pages in combined mode.

- A profile opens on its first page. Reorder with `pageOrder` if another page should come first; there is no prop for the opening page.
- `routing` picks the mode and `path` the base, `/user` and `/organization` by default. Both can be set once for every profile through the provider's `profile.userProfileProps` and `profile.organizationProfileProps`. Two profiles on one page need different bases. In path mode `path` is where the profile is mounted.
- A profile that unmounts and mounts again starts on its first page. One that is parked and shown again, by `Activity` or anything else that keeps its state, comes back on the page it was on.
- A custom page's `path` is its part of the segment, exactly: no leading, trailing or doubled slash, no leading colon, no percent-encoding, and not a built-in page's. A path that breaks a rule is left out with a warning saying what to write instead.
- A profile shows its loading fallback until every model its pages depend on is ready. A page written before then, by a modal opening at it, is shown once the pages are known.

## Modals

A modal surface declares a base with `path`, `/modal/<id>` by default; the modal is open exactly while there is a segment for that base. `open(options)` writes `initialParts(options)` and the content mounts reading it; `close()` removes the segment. Content receives the base as `path` and routes under it like any owner.

```ts
export const userProfileModal = defineModalSurface<UserProfileModalOptions>({
  id: 'userProfile',
  variant: 'profile',
  load: () => import('./user-profile.modal-content'),
  path: '/modal/user',
  initialParts: options => pageParts(options?.page),
});
```

`useModal(userProfileModal).open({ page: 'security' })` opens a profile on a page. A segment written from outside, by a link or a URL, opens the modal too, and its content loads whenever it is open. The handle has `open`, `close` and `preload` and nothing that reads: a modal's reads and its dialog render beside the app in a `Suspense` boundary of their own, so a modal never holds up the page. Content that suspends needs a boundary of its own inside the modal.

Mosaic's own modals are virtual by default; `routing={{ modals: 'query' }}` on the provider puts them in the query string, `'hash'` in the hash, for every modal at once. In those modes opening pushes a history entry and closing replaces it, so Back closes the modal and a URL with the param opens it. Modals never use the pathname. In every mode a modal closes when the host moves to another pathname, even when the navigation carries its param along; a change of the query string or the hash alone leaves it open. A URL in hash or query mode can carry segments for more than one modal, so two can be open at once; the host keeps them in opening order and an outside press or Escape closes the one on top only.

## Links

A link opens a component on a page from outside it, in every mode. `?l.user=security` lands the owner of `/user` on Security, and `?l.modal.user=account` opens the profile modal on Account, whether they route in memory, the pathname, the hash or the query string. The name is a link prefix and the base with dots for slashes, `l.` for the root; the value is the parts, as in a query-mode param. A host links to a page with it, and a redirect returns through it.

- The prefix is `l` by default. `routing={{ keyPrefix: { link: 'back' } }}` changes it, and Mosaic warns and uses `__clerk_link` when it equals the query prefix. Links named `__clerk_link.user`, which Clerk's backend can generate, are read whatever the prefix is.
- Every param that starts with the link prefix and a dot is Mosaic's, on every page under the provider: `l.ref` is removed as the page loads whether or not anything owns `/ref`. A host with params of its own under `l.` changes the prefix.

- The link is removed from the URL as the page loads, and held until a component that owns its base is on the page. It is then written to that component in its own mode, once, and wins over the page the component was on.
- A component that appears later on the same page, behind a tab or once its data loads, still opens on the linked page. When the pathname changes first, the link is dropped. A reload before the component shows does not bring it back.
- Mosaic reads links inside a `Suspense` boundary of its own, so a host needs nothing for them. They apply after the page hydrates; the server renders the component's own page.
- A base with a dot in it cannot be linked to.
- A modal can be linked to while its host is mounted, whether the provider mounts it or the app does with the surface's `Host`.

### Returning after a redirect

A flow that leaves the page and comes back, such as an OAuth or enterprise connection, hands Clerk the URL to return to. Build it with `useReturnUrl`, anywhere `useRouter` can be called:

```ts
const returnUrl = useReturnUrl();

await user.createExternalAccount({ strategy, redirectUrl: returnUrl() });
```

`returnUrl()` returns the page's absolute URL as it is when called, with the owner's current page and its params written in: as a link for a component in virtual mode, in the component's own place otherwise. A component that renders on several pages comes back to the one it was used on. `returnUrl(name, params)` names another page of the owner's instead, typed like `go` through `useReturnUrl<typeof routes>()`. Both use the owner's table, so a return to its root is the base. It never navigates. Outside a scope it returns the page's URL unchanged. Call it from a handler: it throws where there is no `window`. A host that cannot redirect the page, a desktop app, returns through `__internal_oauthTransport` instead, as the connected accounts section does.

What comes back is the route and nothing else. A modal reopened by a link gets the provider's `profile` options, a flow's machine starts in its first state, and a section reads its resources again, which is what shows the result of the redirect. The profile sections that redirect return to the page of the profile they left, modal or inline.

## Seeing it run

The swingset has a Routing section at `/routing`, `packages/swingset/src/app/(explorer)/routing`, that shows every mode on components with nothing in them but routing: a page with host links into its steps, two components side by side, a modal and a modal on a modal, tabs in the pathname, multiple tabs on one page, and a page with modals opened from inside it. None of it needs a session. The live user profile and switcher pages keep a mode switch for the real components.

## Tests

- The contract every mode keeps is in `src/routing/__tests__/location-contract.test.tsx`, run for all four modes. Add a behaviour there when it should hold in every mode, and add a mode there before anything else.
- To test routing in a hook, wrap it in `RoutingConfigProvider` and `OwnerRegistryProvider` with an `initial` map of base to parts, and read virtual segments with `useVirtualEntries` or `useVirtualSegment`. Both providers are needed: writes to `window.history` wait for the provider to settle, and the registry renders the link consumer.
- Feature tests render inside `MosaicProvider` and read segments the same way. `useVirtualSegment` returns `undefined` for a base with no segment, which is how a test tells "cleared" from "empty".
