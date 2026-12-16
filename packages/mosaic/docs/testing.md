# Testing

Read this when you write, move or review a test in `packages/mosaic` (`*.test.ts(x)`, `*.feature.test.tsx`, `*.browser.test.tsx`, `*.visual.test.tsx`, `*.test-d.ts`, or anything under `__tests__/`). It covers which tier a behavior belongs in, where test files go, the feature-test toolkit and screenshot tests; what a feature test should assert for each layer is in the Testing section of [Models](models.md#testing), [Controllers](controllers.md#testing) and [Views](views.md#testing).

Worked example: `src/features/switcher/__tests__/switcher.feature.test.tsx`.

## Rules

- A test fails if, and only if, the feature stops doing what it is for. Before writing or reviewing one, ask "when will this fail?" If the answer includes a refactor that keeps the behavior, a renamed helper, or something the test does not control (real network, timing), the test is wrong ([The Golden Rule of Assertions](https://www.epicweb.dev/the-golden-rule-of-assertions)).
- Mostly integration ([Write tests. Not too many. Mostly integration.](https://kentcdodds.com/blog/write-tests)). Each test should buy confidence that the feature works for a user; past that point, tests cost more than they return. TypeScript and lint catch shape errors, so tests don't need to.
- A flow is not tested per layer. The props between model, controller and view change every time the flow grows. Test at the two stable boundaries: in, the Frontend API (FAPI); out, what the user sees and can do (roles, text, focus).
- Test each behavior once, at the boundary that owns it. Do not write per-layer tests with mocked layers that repeat a feature test; older ones can go once a feature test covers the same behavior.
- Query like a user (roles, labels, text), assert outcomes (the screen, `navigate`, what FAPI now holds), and spy only at the edge of the feature.

## Three tiers

| Tier    | Files                       | Runs in                                       | Covers                                                                  |
| ------- | --------------------------- | --------------------------------------------- | ----------------------------------------------------------------------- |
| Unit    | `*.test.ts(x)`              | jsdom (`pnpm test`; happy-dom for primitives) | Pure helpers, shared primitives (`useForm`, `Dialog`, machines), timing |
| Feature | `*.feature.test.tsx`        | Chromium (`pnpm test:feature`)                | A feature end to end: real `Clerk`, real layers, FAPI faked with MSW    |
| E2E     | `/integration` (Playwright) | Real apps against a real Clerk backend        | Framework wiring, redirects, real sessions. Not written per Mosaic flow |

A feature test owns everything the feature does on screen, including edge cases, busy states and errors. Default to one for behavior the user can see. Reach for a unit test when it is the better tool: logic with many combinations (pull it into a pure function and test the table), states or timing awkward to produce through FAPI (a resend countdown, with fake timers), or a bug much easier to pin at one layer. `src/__tests__/async.ts` has `deferred<T>()`, `tick()` and `noop`.

E2E proves only what a faked FAPI cannot: the framework SDK mounts the component, an action really changes the session (sign-out clears it, a switch survives a reload), a route the component sends the user to exists, and components from another package (the `UserProfile` modal) render what Mosaic hands them. Keep a feature's E2E to one short smoke file.

Most visual states (loading, empty, every error, every variant) are Swingset stories with plain props, reviewed by eye. A small screenshot suite covers representative compositions ([Screenshot tests](#screenshot-tests)). Do not duplicate every story as a test.

## Test placement

Keep test files out of the way of the implementation, so a folder reads at a glance.

- One test file can sit beside the code. When a folder gets a second, create `__tests__/` and move both into it.
- Features and blocks use `__tests__/` from their first test.
- Once a folder has `__tests__/`, every test file in that folder goes in it, including fixtures and helpers, which always go there.
- `__tests__/` goes in the folder whose code it tests, not a parent (`user-profile-password-section/__tests__/`, not `user-profile/__tests__/`). A test spanning several subfolders goes in the folder that holds them all.
- Type tests (`*.test-d.ts`) stay beside the code. `pnpm typecheck` checks source; `pnpm typecheck:test` checks tests and fixtures; keep declaration type tests beside the API they describe.
- Name a feature test after the component it renders.

Existing tests that break these rules move when their folder next changes.

## Running

```bash
pnpm --filter @clerk/mosaic typecheck:test            # every test and fixture, without declaration emit
pnpm --filter @clerk/mosaic test                      # unit tests (jsdom and primitives)
pnpm --filter @clerk/mosaic test:feature              # feature tests (Chromium)
pnpm --filter @clerk/mosaic test:feature user-button  # one feature
pnpm --filter @clerk/mosaic test:browser              # layout tests (Chromium)
pnpm --filter @clerk/mosaic exec vitest run           # every project
```

- jsdom and happy-dom have no layout engine, so every rect is 0 and a test on position, size or scrolling always passes there. Name it `*.browser.test.tsx` so it runs in Chromium.
- Feature and browser tests need `pnpm playwright install chromium` once. They import the built `@clerk/clerk-js`, so run `pnpm turbo build --filter=@clerk/clerk-js` after changing it.
- Failure screenshots land in `.vitest/`. Console output from passing tests shows only with `--reporter=verbose`.
- CI explicitly typechecks tests even when Turbo restores a cached build; test files are excluded from the build cache inputs.
- CI runs feature and screenshot tests in separate `Mosaic Feature Tests` and `Mosaic Visual Tests` jobs, so the repo-wide unit job never needs a browser.

## Feature tests

A feature test runs the real `Clerk` from `@clerk/clerk-js` in Chromium. MSW answers its FAPI requests from a service worker, so everything from Clerk's resource classes up to the DOM is production code.

```tsx
it('makes the selected organization active and closes', async () => {
  serveFapi({
    client: fapiClient([fapiSession({ id: 'sess_1', user: alice, last_active_organization_id: 'org_1' })]),
    memberships: { [alice.id]: [fapiMembership(acme), fapiMembership(other)] },
  });
  await renderWithClerk(<Switcher />);
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: /Open account menu/ }));
  await user.click(await screen.findByRole('button', { name: 'Other' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

  await user.click(screen.getByRole('button', { name: /Open account menu/ }));
  expect(await screen.findByRole('button', { name: 'Acme' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Other' })).toBeNull();
});
```

### The toolkit (`src/__tests__/feature/`)

- **`fapi.ts`**: typed `fapi*` builders for FAPI JSON (the file is the list). They reuse `@clerk/shared/types`, with test-local shapes in `wire.ts`. Backend serialization establishes nullable absent sign-up verifications, plain external-account verification, `password_enabled`, optional verification fields, and nullable completed sign-in factors. These client-side types help author fixtures, but do not prove that a response matches the server; casts and unchecked test files can still hide drift. `fapiEnvironment(overrides)` shallow-merges per section (`{ organization_settings: { enabled: false } }`).
- **`fake-fapi.ts`**: `serveFapi(seed)` registers stateful handlers and returns the live state; mutations update it, so later reads see them and a test can assert on it (`fapi.client.sessions`). Membership seeds are keyed by user ID; absent keys use the session user’s seeded memberships. The live `memberships` list owns membership state, including `public_user_data.user_id`; client users and user-specific reads project from that list. Public user data is refreshed from canonical session users; seeded members without a session retain their supplied data. Mutate the list when changing membership state in a test. Assigning a client with conflicting embedded memberships throws with a repair instruction. `holdRequests(method, path)` holds matching requests open: assert the in-flight UI, then `release()` them to `serveFapi`, or `fail({ status: 422, code: 'form_param_invalid', meta: { param_name: 'name' } })`. Structured failures preserve status, message, metadata and headers; an omitted argument retains the generic 400 default. `failOnce` supplies the same structured failure for one matching request. `serveFapi` rejects duplicate setup; `reseedFapi` explicitly replaces handlers and state for deliberate retry scenarios. Finish the previous operation before reseeding. A seed whose environment has `display_config.instance_environment_type: 'development'` serves a development instance: `renderWithClerk` then loads Clerk with a `pk_test` key, so `clerk.instanceType` is `'development'`.
- **`fake-fapi/`**: fakes for larger endpoint families, each seeded through its own `serveFapi` key; read the file for its shape. `verification.ts` fakes session reverification, seeded with `serveFapi({ verification: { firstFactors, secondFactors, secrets } })`. It follows the server's level rules and rejects what the server rejects (calls before start, in the wrong status, with a strategy the user lacks, or an unprepared email, phone or passkey attempt); wrong passwords and codes answer 422. `sign-up.ts` derives a sign-up's field lists from the environment, rejects a strategy the instance does not allow, and fails a verification after three wrong codes, as FAPI does. An email in one of `enterpriseDomains` is kept off the sign-up, which answers with `email_address: null` and `enterprise_sso` missing, as FAPI does. An OAuth provider's email in one of those domains is not modeled: FAPI sends that browser on to the identity provider from its own callback, so no such return reaches the app. It mirrors an instance with enumeration protection off, so a taken identifier answers `form_identifier_exists` on sign-up and an unknown one `form_identifier_not_found` on sign-in; with protection on, FAPI hides both until the verification fails. Seed one in progress with only what the user entered (`fapiSignUp({ email_address, password_enabled: true })`), never through `clerk.client.signUp`. `sign-in.ts` signs in with an identifier and a password, seeded with `serveFapi({ signIn: { users: { 'ada@example.com': { password } } } })`; the key is what the user types, an email address or a username. An identifier with no user answers `form_identifier_not_found`, one a client session already holds answers `identifier_already_signed_in` with that session, and a wrong password answers `form_password_incorrect`. A user's `firstFactors` sets what the sign-in lists, and a user with `secondFactors` gets `needs_second_factor` for the right password. `fapi.signIn.creations` and `fapi.signIn.attempts` record each request, with the sign-in each attempt was sent to.
- **`auth-signals.ts`**: `resetAuthSignals()` empties clerk-js's sign-in and sign-up signals, which every `Clerk` instance on the page shares. The setup file calls it before each test. A test that plays a full-page redirect and renders a second `Clerk` calls it between the two, as a page load would: clerk-js keeps an unfinished sign-up when the new client has none, so without the reset a sign-up FAPI already finished shows up again.
- **`menu.ts`**: `openMenu(user, trigger)` resolves with the open menu. A mouse press opens a menu one frame later, so querying a `menuitem` straight after `user.click` races it.
- **`wallets.ts`**: `registerWallets(...wallets)` registers wallet-standard wallets the way a browser extension does and returns the unregister, and `solanaWallet(name, options?)` builds one that signs what the fake FAPI checks. `stubEvmModules(clerk)` answers Clerk's Coinbase and Base SDK imports with `window.ethereum`, so one stubbed `ethereum` serves every EVM wallet. `holdWalletRegistry()` holds the browser's fetch of `@wallet-standard/core` until you `release()` or `fail()` it. A page loads the module once, and keeps a failed load failed, so only the first load in a test file can be held: put each test that needs the loading window or the failure in its own file.
- **`render.tsx`**: `renderWithClerk(ui, options?)` renders inside `ClerkContextProvider` and `MosaicProvider`, loads Clerk with `standardBrowser: false` (a test's Clerk is never disposed, and its cookies would leak into later tests), and returns `{ clerk, navigate, rerender, ... }`. Options name their purpose, for example `renderWithClerk(<Switcher />, { loadOptions: { signInUrl: '/sign-in' }, profile: { combined: false } })`; read `render.tsx` for the option types. `navigate` is the router Clerk was loaded with. clerk-js keeps one `Client` for the page and every `Clerk` reads it, so each call drops it first: a test's Clerk starts without the last test's sessions, sign-in and sign-up, as a page load does.

The setup file (`vitest.setup.browser.mts`) starts the worker and focuses the window. Before each test it moves FAPI to a new host, and it retires the test’s host before cleanup removes handlers. A request from a previous test, or its response, never settles, so it cannot reach this test or, by failing, make clerk-js announce that test's resources to this one. It also resets clerk-js's sign-in and sign-up signals, which every `Clerk` instance shares. After each test it resets handlers and the shared query cache, and fails the test on any FAPI request without a handler or any hold never released or failed. The final FAPI handler records unsupported requests and rejects them locally, including requests whose more specific handler declined to answer. They never fall through to the network. When a feature needs a new endpoint, add a handler to `serveFapi` that mirrors what FAPI returns.

### Extending the fake

For independently checked response contracts and known gaps, see [Fake FAPI contract evidence](internals/fake-fapi-contracts.md).

Start with the handler registration in `serveFapi` and the seed types beside it. Follow the endpoint’s existing family before adding another handler. A feature test should seed every endpoint its mounted surface reads, even when the test only checks navigation; for example, `activeDevices: []` explicitly serves an empty device list.

For a new operation:

1. Establish the request fields, response envelope, HTTP status and state transition from backend code or a sanitized real response. Record the evidence in the change description. Shared TypeScript types alone are not evidence of server behavior.
2. Add only the behavior the feature needs. Keep unsupported inputs explicit instead of returning success for requests the fake does not understand. Check that rejection leaves state unchanged.
3. Add a focused fake-contract regression for the wire behavior and a feature test for the visible outcome. Check that the regression fails when the protection is removed.
4. Read request bodies before reading the state that a mutation will replace, so an asynchronous body read cannot overwrite a newer update.

For interactions beyond clicks, inspect the existing helpers under `src/__tests__/feature/` first. For example, `dialog.ts` handles opening a dialog, `routing.tsx` provides a routing scope, and `image.ts` and `drag.ts` support file interactions. Keep their signatures in code rather than copying them into a test-local helper.

### Testing the harness

Transport isolation is exercised in `src/__tests__/feature/isolate-fapi.test.ts` with controlled promises. Each case starts its own request, advances its own host, and completes the old transport or body read. Browser integration checks live in `fake-fapi-isolation.feature.test.tsx`; the one intentional `standardBrowser: true` case lives alone in `fake-fapi-cookie-cleanup.feature.test.tsx`, so its file iframe teardown also destroys Clerk’s non-disposable cookie subscriptions. Do not put normal feature cases in that file. Both Clerk generations belong in the same case so filtering or shuffling cannot skip the setup.

Use request-specific gates and an observable completion when testing stale results. Releasing a hold means the fake may answer; it does not mean Clerk consumed the response or React committed the resulting screen. `holdRequests` exposes `received` and `responded` promises for its first matching request. The response milestone is MSW’s mocked response, not a React commit. Await the specific Clerk operation inside `act`, then assert the visible outcome. A global network-idle check is unsuitable because some requests are deliberately held or quarantined forever.

### Order matters

Call `serveFapi`, then any `holdRequests`, then `renderWithClerk`. Handlers added later win, so a hold comes after the defaults it overrides. To hold a request made during a user action, add the hold after the render and before the click.

### Guidelines

- To await a specific Clerk operation, a spy may observe its returned promise while preserving its implementation. Replace implementations only for modals another package owns (`clerk.openUserProfile`, `openCreateOrganization`) with `vi.spyOn(clerk, ...).mockImplementation(() => {})`. Do not mock Clerk hooks or Mosaic modules.
- Never assert a controller's state or a prop.
- Popovers and dialogs run exit transitions, so wait for them to go: `waitFor(() => expect(...).toBeNull())`.
- Live regions such as `Card.Banner` are always mounted, so wait for an alert's text, not the alert: `waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(...))`.
- Control time instead of waiting it out. Do not raise a `waitFor` or `findBy*` timeout; hold the request or poll with `holdRequests()` and release it when ready.
- One `describe` per user task, so the file reads like the feature's spec.

### Clerk behaviors worth knowing

- `setActive` only touches the session when the document has focus. The setup focuses the window, so do not blur it by accident.
- clerk-js treats a 422 from a session touch (`setActive`, focus) or a token request as unauthenticated and refetches the client. For generic touch failures use an explicit 400; use 422 only when testing that unauthenticated behavior. Form errors on other endpoints are real 422s (a wrong password or code).
- After a touch, `getToken` is served from the token the touch returned, so there is no tokens request to hold during an organization switch. To observe Clerk's transitive state, route the action through navigation and make `navigate` return a pending promise.

## Screenshot tests

The `visual` project runs `*.visual.test.tsx` in Chromium with the feature project's Clerk and MSW setup. Tests and fixtures live in Mosaic beside the feature, never importing Swingset stories or fixtures.

```bash
pnpm --filter @clerk/mosaic test:visual
pnpm --filter @clerk/mosaic test:visual:update
```

- Screenshots are made and compared only inside one digest-pinned Playwright image, locally and in CI, because fonts and Chromium draw differently per OS. Both commands need Docker and install Linux dependencies into Docker volumes, leaving your `node_modules` alone. Calling Vitest directly bypasses the image.
- `test:visual` compares without changing baselines. `test:visual:update` deletes the Linux baselines, rewrites every screenshot, and on failure restores the tracked ones from the git index, so stage any baseline changes you want to keep first; unstaged edits and untracked baselines are lost. Review the changed images and commit them under each test's `__screenshots__/`. Failed comparisons write actual, expected and diff images under `.vitest/attachments/`.
- Add a screenshot only for a layout or visual state the existing ones miss. Capture the element under test (a dialog, a popup, the container), not `page`. Content taller than the viewport is cut off, so resize the viewport to the content first, as the user profile tests do.
- The suite fixes the viewport, the bundled Inter font, color scheme, locale, time zone and device scale, disables motion, hides carets, and allows zero mismatched pixels. Use deterministic fixture data and avatar fallbacks, and wait for content (including portaled menus) and its images (`image.decode()`) before capturing. Provider icons from `img.clerk.com/static/` are served from `test/public/provider-icons/`, and any other `img.clerk.com` request fails, so a screenshot never depends on the network; add the icon there when a test shows a new provider.
- Baselines name the browser and OS. Only the `-chromium-linux.png` baselines are committed; `-darwin` and `-win32` ones, written when Vitest runs outside the image, are git-ignored. The `Mosaic Visual Tests` job is advisory: a difference shows as a warning and in the job summary, but a failed build or a crash before images are written fails it. On a difference, download `mosaic-visual-failure-artifacts-<run-id>-<run-attempt>`, review `.vitest/attachments/`, then run `test:visual:update` locally and commit the approved baselines.

### Bounded confidence runs

`pnpm --filter @clerk/mosaic test:feature:confidence` runs the critical harness, password, Protect and reverification tests with three fixed shuffle seeds. The installed Vitest 5 CLI supports `--sequence.shuffle` and `--sequence.seed`; there is no assumed repeat flag. Each run is a new process with `--retry=0` and stops the command on failure. Reproduce one seed with `pnpm --filter @clerk/mosaic test:feature fake-fapi sign-up.protect user-profile-password reverification --sequence.shuffle --sequence.seed=173 --retry=0`.

CI runs this command after the full feature suite. The full suite retains parallel file execution and one retry for the existing flake reporter; the focused runs do not retry. JSON reports and failure screenshots in `.vitest/` are uploaded on failure. Reports identify the test, failure and duration; filenames preserve each seed. These bounded runs detect ordering failures; they do not measure a long-term flake rate. The three security error-state tests use the existing `__createClerkTestQueryClient` to disable query retry delays; they exercise terminal failures and manual retry, not TanStack's backoff policy.

For endpoint ownership, start with the registrations in `fake-fapi.ts`. Account/profile/password and organization setup are there; each imported family owns its handlers and seed types. `fake-fapi/shared.ts` owns envelopes, typed error responses and user lookup/update. `wire.ts` holds backend wire differences from SDK types; internal scenario controls stay in each family's state, never in a wire sentinel. The helper entry points remain in `fake-fapi.ts`; `async.ts`, `render.tsx`, `auth-signals.ts` and `isolate-fapi.ts` own operation gates, mounting, signal reset and transport quarantine respectively. Follow the [contract evidence](internals/fake-fapi-contracts.md) before changing a family.

### Settling and timeouts

A negative assertion needs a meaningful boundary: first await the completed action or the resulting screen, then assert what must stay absent. Sleeping for an arbitrary duration does not prove a request finished. Do not move a sleep into a helper to hide it from lint.

`mosaic/no-feature-test-delays` checks feature tests for direct promise-based `setTimeout` sleeps and literal timeout overrides above the configured defaults (3 seconds for Testing Library, 5 seconds for a test). It recognizes imported Testing Library queries and Vitest test functions, including aliases. It does not follow arbitrary helper calls, computed durations or options passed through variables; those still need review against the guidelines above.

For error-state tests that preserve automatic retries but do not test backoff, use the existing `__createClerkTestQueryClient` from `@clerk/shared/react` and set its defaults to `{ queries: { retryDelay: 0 } }` before rendering. Keep assertions on the error and the user's ability to retry.

Intentional timing cases need a local disable with the reason described in [Lint](lint.md#rules); say which timing behavior is under test. Calling `useFakeTimers` somewhere in a file does not exempt unrelated real-time sleeps. Browser measurement, animation frames, `userEvent`, and timers that perform work rather than simply resolve a sleep remain allowed.
