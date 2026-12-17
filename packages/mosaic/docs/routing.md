# Routing

Read this when you build a component with pages or steps of its own, one that reads a param from the URL, or a modal, or change where any of them keeps its place.

Worked examples: `src/features/sign-up/sign-up.tsx` (routes), `src/features/waitlist/waitlist.tsx` (reads the URL, no routes), `src/features/user-profile/user-profile.modal.ts` with its `user-profile.modal-content.tsx` (a modal).

How a Mosaic component keeps its place in the page's location, and how a host or a modal puts it there. The reasoning is in the [decision records](edrs/README.md); this guide is about using what they decided.

## Rules

- Import from `src/routing`, its index file. The other files are internal, and lint stops an import of one. `src/modals` also has `src/routing/modals`. Tests may import any of them.
- Derive the page or step from `route`, and change it with `go`. Never copy it into state.
- Render the component's `fallback` while `route` is undefined, or while `useUrlReady()` is false.
- Never read `window.location` in a feature. Read params with `useSearchParams()`, after the wait.
- Give `useRouterScope` the component's public `name`, which its warnings use, and pass on `routing`, `path` and `routingKey`.
- Say on every modal whether it `canBeInUrl`, and start its key with `modal.`.
- Build the URL a redirect comes back to with `useReturnUrl()`.

## The model

A component owns one segment of the location: a slot, and the parts in it, `security` for the user profile's Security page. `/user/security`, `#/security` and `?route=/security` are the same segment spelled in three modes. Which page is open is the location's to say: the component reads its segment, derives a route from it, and navigates by writing new parts. It holds no routing state of its own, so Back, reload and deep links work by construction rather than by handling.

Where the segment lives is the component's `routing`:

- `virtual` keeps it in memory, in `MosaicProvider`, and the browser URL does not change. The default.
- `path` keeps it in the pathname under `path`, `/user/security`, as the legacy components do.
- `hash` keeps it in the hash, `#/security`, as the legacy components do.
- `query` keeps it in a query param, `?route=/security`.

The same component code runs in every mode. The host, not the component, decides where its segment lives.

### One default slot per page

A page has one default slot, and the routed component without a `routingKey` uses it: the pathname under `path`, `#/security`, `?route=/security`, or in virtual mode nothing, with returns from a redirect coming back through `#/security`. A page with one routed component needs nothing more, and its URLs look as they did with the legacy components.

Every other routed component on the page takes a `routingKey` and keeps its segment under it, `#billing=/plans` or `?billing=/plans`. In virtual mode a key names its segment in memory and its returns, `#billing=/plans`. Two components in the default slot, or two with one key, share a route, so one can open a page meant for the other, and Mosaic warns with both their names. That holds in virtual mode too: nothing shows in the URL, but a link or a return from a redirect uses the key to open the right one. A key starts with a letter or digit and holds only letters, digits, `.`, `-` and `_`; it cannot be a param Clerk's own URLs carry, such as `redirect_url`, the initial values or anything starting with `__clerk_`, or the provider's `queryParam`. Path mode takes no key: the pathname under `path` is the component's own.

## URL modes

- In `path` mode `path` is where the component is mounted, so a host with a catch-all route at `/account/[[...page]]` passes `path='/account'`. One component per page can use the pathname; a second one takes another mode and a `routingKey`.
- A value starts with `/` and holds the parts, each percent-encoded where it has to be, joined with `/`: `?route=/billing/statement/st_1` is the statement page. A page owner on its root has no entry at all. Mosaic writes only its own pairs, so the host's other params stay exactly as written, and a value whose slashes a host re-encoded, `%2Fbilling%2Fstatement`, still reads.
- `routing={{ queryParam: 'tab' }}` renames the default query slot, `?tab=/security`, when `route` is the host's.
- In `hash` mode the hash is shaped like a URL: the default slot's path, then the keyed entries as a query, `#/security?billing=/plans`. A host anchor such as `#top` is kept beside them, `#/security?top`, and comes back once Mosaic's entries are gone, but it stops scrolling while they are there. A host that routes with the hash cannot also host a hash-mode component: give its Mosaic components a `routingKey` and another mode.
- A navigation pushes a history entry; a correction to the first page and a modal closing replace. Back moves through a component's pages. Reloading or sharing the URL opens the page it names.
- `routing` is fixed when the component mounts; a changed prop warns and is ignored. The profiles remount themselves on their first page when their prop changes.
- The server renders the component's `fallback` in every mode, since the hash it cannot see may name the page. See [Wait for the URL](#wait-for-the-url).
- Without an adapter the URL modes read and write `window.location`. A host router that is not given `push` and `replace` does not see Mosaic's history entries in its blockers or scroll restoration.
- Where there is no `window` at all, as in a native app, virtual mode works as it is and the URL modes need an adapter that is the location: the hooks, `readUrl`, `push` and `replace`.

### The host router

Hand `MosaicProvider` an adapter so a Mosaic navigation and the host's page change in the same commit, and so the host's own navigations reach the component:

```tsx
<MosaicProvider routing={{ adapter: nextRouterAdapter }}>
```

A `RouterAdapter` is a plain object of optional members: `usePathname` and `useHash` are hooks returning that part of the URL as `window.location` has it, `useSearchParams` returns the query string or a `URLSearchParams`, `push` and `replace` navigate the host router to a full URL, and `readUrl` returns the router's current location for a write to start from. Each one the adapter does not have falls back to `window`. The whole adapter is taken from the first render under the provider, so build it once, outside render.

A component in `path` mode calls `usePathname`, in `query` mode `useSearchParams`, and in `hash` mode `useHash`, since each reads only the field it owns. Next has no `useHash`, so there hash mode reads `window`. A write composes from the address bar plus the component's change, whoever performs it. A router whose location is not the address bar, a memory router, provides `readUrl` with `push` and `replace`, and a write composes from that instead.

Under Next.js App Router, copy `packages/swingset/src/lib/mosaic-next-router-adapter.ts`: `usePathname` and `useSearchParams` from `next/navigation`, nothing else. Leave out `push` and `replace`; Mosaic writes `window.history` and Next picks the change up without the server round trip `router.push` would make. Three things to know:

- A component in `query` mode calls `useSearchParams`, so a statically rendered route that hosts one needs a `Suspense` boundary above it or `next build` fails, as it does for any component that calls that hook. Under Cache Components a component in `path` mode on a dynamic segment needs one too, for `usePathname`. `MosaicProvider` itself needs none: its own reads, for routes in the hash and modals, sit in boundaries of their own.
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

const { route, params, go, scope } = useRouterScope(routes, {
  routing,
  path: mountPath(routing, path, 'Account'),
  routingKey,
  name: 'Account',
  root: 'account',
});

if (route === undefined) {
  return fallback;
}
```

`routing` is fixed for as long as a component is mounted, so a public component renders this one with `key={routing}`. `mountPath` throws when `path` is missing in path mode.

- `root` is the route that lives at the root of the slot. `go(root)` writes the segment with no parts, and parts nothing matches show the root and are corrected to it.
- `notFound(parts)` may name the route unknown parts go to instead of the root, as the combined profile does for an unknown organization page.
- `route` is a name from the table, or `undefined` while the component has to wait: render its `fallback` then. It waits for the URL on its own ([Wait for the URL](#wait-for-the-url)). If the table depends on data that has not arrived, pass `ready: false` until it has; nothing is written meanwhile, so parts the table cannot match yet are kept.
- `go('statement', { statementId })` writes the parts for a name. Param types come from the pattern. A third argument, `{ replace: true }`, leaves no history entry, for a move the user did not make. There is no way to navigate to a URL from here; anything outside the segment is an exit through `clerk-js`.
- A pattern literal is written decoded, `api keys` not `api%20keys`; `:name` captures a part, `:name?` may be absent. The pattern `''` is the root itself. A part may contain any character except a slash.
- Render `<MosaicRoutingScope scope={scope}>` around children that route inside the segment. They call `useRouter()` and get the owner's `route`, `params` and `go`, never redirecting on their own. `useRouter<typeof routes>()` types the names; an owner module can export that as a hook beside its table.

A route the component's state does not allow, such as a code step with nothing to verify, is corrected with `useRouteGuard` (`src/routing/use-route-guard.ts`).

## Wait for the URL

A link from outside carries its route and Clerk's params in the hash, and Mosaic moves them before anything uses them ([Routes in the hash](#routes-in-the-hash)). Until the URL is final a component does not know what to show, so it renders its `fallback`.

- A component with routes gets this from `useRouterScope`: `route` is `undefined` until then.
- A component without routes that reads the URL, such as `Waitlist`, calls `useUrlReady()`. It takes no slot and no `routingKey`.
- Read params with `useSearchParams()`, in a component that renders only after the wait. It returns the page's query string and follows it, in any framework. Call it from the model of the inner component; `Waitlist` reads it there, shortened here.

```tsx
export function Waitlist(props: WaitlistProps) {
  const isUrlReady = useUrlReady();
  return isUrlReady ? <WaitlistContent {...props} /> : <>{props.fallback}</>;
}

function WaitlistContent(props: WaitlistProps) {
  const email = useSearchParams().get('email_address') ?? '';
  // …
}
```

Outside production `useSearchParams()` throws until something on the page has finished waiting, so a test that renders a model on its own has to render it under a component that waits.

With nothing in the hash for it, a component is ready before the browser paints. When the host's router never applies a change, it stops waiting after a second.

`useSearchParams()` keeps nothing. A component that needs a value after the host may have dropped it copies it, as `SignUp` does with an invitation's ticket; one that only prefills a form passes it as the form's initial value. Take a param that has been used up out of the URL with `useRemoveQueryParams()`.

## Profiles

`UserProfile`, `OrganizationProfile` and `Profile` route their pages through one table built from the page ids: the first page in navigation order is the root with no parts, every other page has the parts legacy used, `api-keys` for `apiKeys`, a custom page's `path` for a custom page, and `organization/...` for the organization pages in combined mode.

- A profile opens on its first page. Reorder with `pageOrder` if another page should come first; there is no prop for the opening page.
- `routing` picks the mode, `routingKey` the slot and, in path mode, `path` where the profile is mounted; a profile in path mode without one throws. All three can be set once for every profile through the provider's `profile.userProfileProps` and `profile.organizationProfileProps`. Two routed profiles on one page need a `routingKey` on at least one of them.
- A profile that unmounts and mounts again starts on its first page. One that is parked and shown again, by `Activity` or anything else that keeps its state, comes back on the page it was on.
- A custom page's `path` is its part of the segment, exactly: no leading, trailing or doubled slash, no leading colon, no percent-encoding, and not a built-in page's. A path that breaks a rule is left out with a warning saying what to write instead.
- A profile shows its `fallback` until the URL and every model its pages depend on are ready. A page written before then, by a modal opening at it, is shown once the pages are known.

## Modals

A modal surface declares a `key`, which is required; the modal is open exactly while its slot has a segment. A modal on its root keeps `key=/`, since the entry being there is what keeps it open. `open(options)` writes `initialParts(options)` and the content mounts reading it; `close()` removes the segment. Content receives `routing` and `routingKey` and routes in the modal's slot like any owner. A modal never takes the page's default slot.

Every definition says whether the modal `canBeInUrl`. Say `true` when an app could want to link to it, as with a profile, and `false` for an action, such as inviting members, which then stays in memory whatever the app configures. Its key is an address an app can come to depend on once it can be in the URL, so when in doubt say `false`.

```ts
export const userProfileModal = defineModalSurface<UserProfileModalOptions>({
  id: 'userProfile',
  variant: 'profile',
  canBeInUrl: true,
  load: () => import('./user-profile.modal-content'),
  key: 'modal.user-profile',
  initialParts: options => pageParts(options?.page),
});
```

The content is the default export of the file `load` imports. It gets `ModalContentProps`: the `options`, `close`, and the `routing` and `routingKey` of the modal. Content with routes passes both on, since without the key it would take the page's default slot; content without routes leaves them.

```tsx
export default function UserProfileModalContent({ options, close, routing, routingKey }: ModalContentProps<Options>) {
  const { route } = useRouterScope(routes, { routing, routingKey, name: 'UserProfile', root: 'account' });
  // …
}
```

Mount the surface once, above everything that opens it. Mosaic's own go in `modalSurfaces` in `src/mosaic-provider.tsx`, which renders them for the whole app; any other is mounted with `<myModal.Host>` around the tree.

`useModal(userProfileModal).open({ page: 'security' })` opens a profile on a page. A segment written from outside, by a route in the hash or a URL, opens the modal too, and its content loads whenever it is open. The handle has `open`, `close` and `preload` and nothing that reads: a modal's reads and its dialog render beside the app in a `Suspense` boundary of their own, so a modal never holds up the page. Content that suspends needs a boundary of its own inside the modal.

Mosaic's own modals are virtual by default; `routing={{ modals: 'query' }}` on the provider puts the ones that can be in the URL in the query string, `'hash'` in the hash. Those are the profiles, under `modal.profile`, `modal.user-profile` and `modal.organization-profile`. An app that wants to link to a modal picks one of these modes; a virtual modal has no address an app can rely on. In the URL modes opening pushes a history entry and closing replaces it, so Back closes the modal and a URL with its entry opens it. Modals never use the pathname. In every mode a modal closes when the host moves to another pathname, even when the navigation carries its entry along; a change of the query string or the hash alone leaves it open. A URL in hash or query mode can carry segments for more than one modal, so two can be open at once; the host keeps them in opening order and an outside press or Escape closes the one on top only.

## Routes in the hash

The hash addresses a component from outside, in every mode. `#/security` opens the component in the page's default slot on Security, whether it routes in memory, the pathname, the hash or the query string. It is the format Clerk's URL builders and the legacy components already use, `/sign-up#/continue?redirect_url=…`, so links Clerk builds reach a Mosaic component unchanged. `#billing=/plans` opens the virtual component keyed `billing` on Plans. A virtual modal comes back from a redirect the same way, through its own key, but that form is Mosaic's and not one to link with.

- A component takes a route it has. One it doesn't have may be the host's, and stays in the hash. A component in path mode takes any, since the page is its own, and `#/` takes it to its first page.
- Once the owner is on the page and knows its routes, the route moves to where the owner keeps it, in one replace: under `path` in path mode, into its param in query mode, into memory in virtual mode. A hash-mode owner reads it where it is.
- Clerk's params in the hash, such as `redirect_url` or `email_address`, move into the query string with the default slot's route, replacing a param of the same name in place. The host's own params stay in the hash. Clerk's params belong to the page, not to a component: without a route, `#/?email_address=…`, they move for any component that uses the URL, with or without a `routingKey`.
- A link can name a page of a path-mode component and a modal at once, `/user#/security?modal.x=/`, but the modal can close again: the page changes the pathname, and a modal closes when that happens. Use one or the other.
- A route that would leave a path-mode component's `path` is not moved, and stays in the hash with its params.
- The route stays in the hash until its owner mounts, so a component that appears later on the same page, behind a tab or once its data loads, still opens on it. With no owner, the hash is the host's and nothing touches it.
- Mosaic reads the hash inside a `Suspense` boundary of its own, so a host needs nothing for it. The server never sees the hash, so a component renders its `fallback` until the hash has been dealt with ([Wait for the URL](#wait-for-the-url)).
- A host that routes with the hash keeps its own routes, except one that shares a name with a page of a component in the default slot. Give the components a `routingKey` to rule that out.
- In hash and query mode, components that take turns on a page, behind tabs for example, open on the page the URL names. Give them a `routingKey` each if they should not share it.

### Returning after a redirect

A flow that leaves the page and comes back, such as an OAuth or enterprise connection, hands Clerk the URL to return to. Build it with `useReturnUrl`, anywhere `useRouter` can be called:

```ts
const returnUrl = useReturnUrl();

await user.createExternalAccount({ strategy, redirectUrl: returnUrl() });
```

`returnUrl()` returns the page's absolute URL as it is when called, with the owner's current page and its params written in its own place: the pathname, its query param or its hash slot, and for a component in virtual mode the hash slot a hash-mode component with its key would use. A return to a page owner's root writes nothing, since the component starts there. A component that renders on several pages comes back to the one it was used on. `returnUrl(name, params)` names another page of the owner's instead, typed like `go` through `useReturnUrl<typeof routes>()`, and a third argument, `{ query }`, brings params back with it. It never navigates. Outside a scope it returns the page's URL unchanged. Call it from a handler: it throws where there is no `window`. A host that cannot redirect the page, a desktop app, returns through `__internal_oauthTransport` instead, as the connected accounts section does.

What comes back is the route and nothing else. A modal reopened from the hash gets the provider's `profile` options, a flow's machine starts in its first state, and a section reads its resources again, which is what shows the result of the redirect. The profile sections that redirect return to the page of the profile they left, modal or inline.

## Seeing it run

The swingset has a Routing section at `/routing`, `packages/swingset/src/app/(explorer)/routing`, that shows every mode on components with nothing in them but routing. None of it needs a session. The live user profile and switcher pages keep a mode switch for the real components.

## Tests

- The contract every mode keeps is in `src/routing/__tests__/location-contract.test.tsx`, run for all four modes. Add a behaviour there when it should hold in every mode, and add a mode there before anything else.
- To test routing in a hook, wrap it in `RoutingConfigProvider` and `OwnerRegistryProvider` with an `initial` map of slot to parts, and read virtual segments with `useVirtualEntries` or `useVirtualSegment`. The slot is the `routingKey`, or for the default slot `virtualId(DEFAULT_SLOT, name)` with the `name` the component gives `useRouterScope`, `''` without one. Both providers are needed: writes to `window.history` wait for the provider to settle, and the registry renders the link consumer.
- Feature tests render inside `MosaicProvider` and read segments the same way. `useVirtualSegment` returns `undefined` for a slot with no segment, which is how a test tells "cleared" from "empty".
