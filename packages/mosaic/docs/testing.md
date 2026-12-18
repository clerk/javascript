# Testing

Read this when you write, move or review a test in `packages/mosaic` (`*.test.ts(x)`, `*.feature.test.tsx`, `*.browser.test.tsx`, `*.visual.test.tsx`, `*.test-d.ts`, or anything under `__tests__/`). It covers which tier a behavior belongs in, where test files go, how to act and query in a test, the feature-test toolkit and screenshot tests; what a feature test should assert for each layer is in the Testing section of [Models](models.md#testing), [Controllers](controllers.md#testing) and [Views](views.md#testing).

Worked example: `src/features/switcher/__tests__/switcher.feature.test.tsx`.

## Rules

- A test fails if, and only if, the feature stops doing what it is for. Before writing or reviewing one, ask "when will this fail?" If the answer includes a refactor that keeps the behavior, a renamed helper, or something the test does not control (real network, timing), the test is wrong ([The Golden Rule of Assertions](https://www.epicweb.dev/the-golden-rule-of-assertions)).
- Mostly integration ([Write tests. Not too many. Mostly integration.](https://kentcdodds.com/blog/write-tests)). Each test should buy confidence that the feature works for a user; past that point, tests cost more than they return. TypeScript and lint catch shape errors, so tests don't need to.
- A flow is not tested per layer. The props between model, controller and view change every time the flow grows. Test at the two stable boundaries: in, the Frontend API (FAPI); out, what the user sees and can do (roles, text, focus).
- Test each behavior once, at the boundary that owns it. Do not write per-layer tests with mocked layers that repeat a feature test; older ones can go once a feature test covers the same behavior.
- Query like a user (roles, labels, text), assert outcomes (the screen, `navigate`, what FAPI now holds), and spy only at the edge of the feature.
- Act and query through `src/__tests__/testing` in every tier ([Acting and querying](#acting-and-querying)). Do not import `@testing-library/user-event` or `fireEvent`, and do not wait for animation frames by hand; lint fails on each.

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
- Type tests (`*.test-d.ts`) stay beside the code. `pnpm typecheck` skips `__tests__/`, so a type test moved there is never checked.
- Name a feature test after the component it renders.

Existing tests that break these rules move when their folder next changes.

## Running

```bash
pnpm --filter @clerk/mosaic test                      # unit tests (jsdom and primitives)
pnpm --filter @clerk/mosaic test:feature              # feature tests (Chromium)
pnpm --filter @clerk/mosaic test:feature user-button  # one feature
pnpm --filter @clerk/mosaic test:browser              # layout tests (Chromium)
pnpm --filter @clerk/mosaic exec vitest run           # every project
```

- jsdom and happy-dom have no layout engine, so every rect is 0 and a test on position, size or scrolling always passes there. Name it `*.browser.test.tsx` so it runs in Chromium.
- Feature and browser tests need `pnpm playwright install chromium` once. They import the built `@clerk/clerk-js`, so run `pnpm turbo build --filter=@clerk/clerk-js` after changing it.
- The real mouse stays where the last test left it, so every browser project moves it off the page before each test (`vitest.setup.pointer.mts`). Otherwise an element rendered under it gets a real `pointerover` on top of the one `hover` fires.
- Failure screenshots land in `.vitest/`. Console output from passing tests shows only with `--reporter=verbose`.
- CI runs feature and screenshot tests in separate `Mosaic Feature Tests` and `Mosaic Visual Tests` jobs, so the repo-wide unit job never needs a browser.

## Acting and querying

`src/__tests__/testing` is the one way a test renders, acts and queries. Its names follow [`@ariakit/test`](https://github.com/ariakit/ariakit/tree/main/packages/ariakit-test); `index.ts` lists them and each has a JSDoc example. Its own tests are in `cases.tsx`, which `testing.test.tsx` runs in jsdom and `testing.browser.test.tsx` in Chromium.

```tsx
it('focuses the menu and returns focus to the trigger on Escape', async () => {
  await render(<ActionsMenu />);

  await click(query.button('Actions'));
  expect(query.menu('Actions')).toHaveFocus();

  await press.Escape();
  expect(query.menu.maybe()).toBeNull();
  expect(query.button('Actions')).toHaveFocus();
});
```

- **Every action settles.** `click`, `hover`, `press`, `type`, `clear`, `paste`, `upload`, `focus`, `mouseDown`, `mouseUp` and `tap` wait for React to render and for two animation frames before they resolve, and so do `render` and the `rerender` it returns. Assert straight after; a popup that opens a frame after a press is already there. Under fake timers they only let React render and run zero-delay timers, so call `advance(ms)` before asserting anything a longer timer or an animation frame schedules. Feature tests keep `renderWithClerk` and use the same actions.
- **Act like a user.** `click` fires the full pointer, mouse and focus sequence. `hover(element, coords?)` moves the pointer, and leaves the element it was on. `press.Enter()` (or `press('d')`) types at the focused element. `type(text, field?)` types a string, where `\b` is Backspace, `\x7f` Delete, `\n` Enter and `\t` Tab; `clear(field)` empties a field, `paste(text, field?)` pastes, and `upload(input, files)` chooses files. `click` and `press` take the modifiers held for that one action, named as on a `KeyboardEvent`: `click(row, { shiftKey: true })`, `press('a', { ctrlKey: true })`, `press.End({ ctrlKey: true })`. A press held across steps is `mouseDown` then `mouseUp`. One test keeps one pointer and keyboard, so a later action sees an earlier one.
- **Fire a single event with `dispatch` only when no action models it**: a pointer gesture, a drag and drop, a wheel, a window `focus` or `resize`, an `animationend`. `await dispatch.pointerDown(sheet, { clientY: 0 })` builds the event by name, `await dispatch(window, new Event('resize'))` fires one you built, and both settle like the actions and resolve to `false` when a handler called `preventDefault()`. React builds `onMouseEnter` from `mouseover`, so a hover is `hover(element)`, not `dispatch.mouseEnter`. Inside a synchronous `act`, such as a first-frame test, click with the element's own `.click()`.
- **Use `nativeInput` in browser tests** when the browser must capture a pointer or determine which element is under it. For example, `await nativeInput(() => userEvent.dragAndDrop(handle, row))` runs the gesture from `vitest/browser` and waits for the DOM to settle. Wrap each step that you need to observe during a gesture.
- **Query with `query`.** `query.<role>(name?)` returns the one match and throws otherwise, and skips elements inside an `inert` subtree, such as the page behind a modal; `query.text` and `query.labeled` match text and labels, and `query.within(element)` scopes the queries. Each has `.maybe` (or `null`), `.all` and `.wait` (until it appears). Role queries and each of their variants also take `.hidden`, which finds elements that are hidden or inert: `query.dialog.maybe.hidden()`.
- **Assert absence with `.maybe(...)` and `toBeNull()`**, focus with `toHaveFocus()`, and something that leaves after an exit transition with `waitFor(() => expect(query.dialog.maybe()).toBeNull())`. When the element could stay mounted but inert, such as a toast held back by `limit`, assert with `.maybe.hidden()` so an inert element still fails the check.
- **Test the first frame with `render` from `@testing-library/react`.** The helper's `render` settles, so `data-starting-style` and other mount-only state is gone by the time it resolves. Import it as `render as renderFirstFrame` so the reason is visible.
- **Wait with `sleep()`** when nothing else changes the DOM, such as before a `rerender` or for animations to start. `nextFrame()` waits exactly one frame and is only for a test that measures layout frame by frame.
- **Check accessibility with `await expectAccessible(container)`**, which runs axe and names each failing rule and node.
- **`screen.getByTestId` is for elements a user cannot reach**, such as an `aria-hidden` indicator.

### Time

Pick the first that works:

1. Inject the time. Read it through `useNow`, or keep a deadline such as `resendAvailableAt` in state the test seeds.
2. Use real time when the wait is a frame or a short delay, and let the actions and `.wait` absorb it.
3. Call `vi.useFakeTimers()` and move time with `advance(ms)`. The actions keep working under fake timers and do not move the clock themselves. Do not pass `shouldAdvanceTime`; it moves the clock in real time, which makes the test depend on the machine's speed.

## Feature tests

A feature test runs the real `Clerk` from `@clerk/clerk-js` in Chromium. MSW answers its FAPI requests from a service worker, so everything from Clerk's resource classes up to the DOM is production code.

```tsx
it('makes the selected organization active and closes', async () => {
  serveFapi({
    client: fapiClient([fapiSession({ id: 'sess_1', user: alice, last_active_organization_id: 'org_1' })]),
    memberships: [fapiMembership(acme), fapiMembership(other)],
  });
  await renderWithClerk(<Switcher />);

  await click(query.button(/Open account menu/));
  await click(await query.button.wait('Other'));
  await waitFor(() => expect(query.dialog.maybe('Account')).toBeNull());

  await click(query.button(/Open account menu/));
  expect(await query.button.wait('Acme')).toBeInTheDocument();
  expect(query.button.maybe('Other')).toBeNull();
});
```

### The toolkit (`src/__tests__/feature/`)

- **`fapi.ts`**: typed `fapi*` builders for FAPI JSON (the file is the list). They return the wire shapes from `@clerk/shared/types`, so a fixture cannot invent a field. `fapiEnvironment(overrides)` shallow-merges per section (`{ organization_settings: { enabled: false } }`).
- **`fake-fapi.ts`**: `serveFapi(seed)` registers stateful handlers and returns the live state; mutations update it, so later reads see them and a test can assert on it (`fapi.client.sessions`). `holdRequests(method, path)` holds matching requests open: assert the in-flight UI, then `release()` them to `serveFapi`, or `fail(code?, longMessage?, paramName?)` with a 400 Clerk error. A seed whose environment has `display_config.instance_environment_type: 'development'` serves a development instance: `renderWithClerk` then loads Clerk with a `pk_test` key, so `clerk.instanceType` is `'development'`.
- **`fake-fapi/`**: fakes for larger endpoint families, each seeded through its own `serveFapi` key; read the file for its shape. `verification.ts` fakes session reverification, seeded with `serveFapi({ verification: { firstFactors, secondFactors, secrets } })`. It follows the server's level rules and rejects what the server rejects (calls before start, in the wrong status, with a strategy the user lacks, or an unprepared email, phone or passkey attempt); wrong passwords and codes answer 422. `sign-up.ts` derives a sign-up's field lists from the environment, rejects a strategy the instance does not allow, and fails a verification after three wrong codes, as FAPI does. An email in one of `enterpriseDomains` is kept off the sign-up, which answers with `email_address: null` and `enterprise_sso` missing, as FAPI does. An OAuth provider's email in one of those domains is not modeled: FAPI sends that browser on to the identity provider from its own callback, so no such return reaches the app. It mirrors an instance with enumeration protection off, so a taken identifier answers `form_identifier_exists` on sign-up and an unknown one `form_identifier_not_found` on sign-in; with protection on, FAPI hides both until the verification fails. Seed one in progress with only what the user entered (`fapiSignUp({ email_address, has_password: true })`), never through `clerk.client.signUp`. `sign-in.ts` signs in with an identifier and a password, seeded with `serveFapi({ signIn: { users: { 'ada@example.com': { password } } } })`; the key is what the user types, an email address or a username. An identifier with no user answers `form_identifier_not_found`, one a client session already holds answers `identifier_already_signed_in` with that session, and a wrong password answers `form_password_incorrect`. A user's `firstFactors` sets what the sign-in lists, and a user with `secondFactors` gets `needs_second_factor` for the right password. A reset code answers `needs_new_password`, and a user's `passwordRejection` makes the right password answer `form_password_pwned` or `form_password_compromised`. `fapi.signIn.creations`, `fapi.signIn.attempts` and `fapi.signIn.passwordResets` record each request, with the sign-in each was sent to.
- **`auth-signals.ts`**: `resetAuthSignals()` empties clerk-js's sign-in and sign-up signals, which every `Clerk` instance on the page shares. The setup file calls it before each test. A test that plays a full-page redirect and renders a second `Clerk` calls it between the two, as a page load would: clerk-js keeps an unfinished sign-up when the new client has none, so without the reset a sign-up FAPI already finished shows up again.
- **`menu.ts`**: `openMenu(user, trigger)` predates the settling actions; it is for tests that still use `userEvent`. New tests `click` the trigger and query the `menuitem` straight after.
- **`wallets.ts`**: `registerWallets(...wallets)` registers wallet-standard wallets the way a browser extension does and returns the unregister, and `solanaWallet(name, options?)` builds one that signs what the fake FAPI checks. `stubEvmModules(clerk)` answers Clerk's Coinbase and Base SDK imports with `window.ethereum`, so one stubbed `ethereum` serves every EVM wallet. `holdWalletRegistry()` holds the browser's fetch of `@wallet-standard/core` until you `release()` or `fail()` it. A page loads the module once, and keeps a failed load failed, so only the first load in a test file can be held: put each test that needs the loading window or the failure in its own file.
- **`render.tsx`**: `renderWithClerk(ui, loadOptions?)` renders inside `ClerkContextProvider` and `MosaicProvider`, loads Clerk with `standardBrowser: false` (a test's Clerk is never disposed, and its cookies would leak into later tests), and returns `{ clerk, navigate, rerender, ... }`. `navigate` is the router Clerk was loaded with. clerk-js keeps one `Client` for the page and every `Clerk` reads it, so each call drops it first: a test's Clerk starts without the last test's sessions, sign-in and sign-up, as a page load does.

The setup file (`vitest.setup.browser.mts`) starts the worker and focuses the window. Before each test it moves FAPI to a new host. A request from a previous test, or its response, never settles, so it cannot reach this test or, by failing, make clerk-js announce that test's resources to this one. It also resets clerk-js's sign-in and sign-up signals, which every `Clerk` instance shares. After each test it resets handlers and the shared query cache, and fails the test on any FAPI request without a handler or any hold never released or failed. When a feature needs a new endpoint, add a handler to `serveFapi` that mirrors what FAPI returns.

### Order matters

Call `serveFapi`, then any `holdRequests`, then `renderWithClerk`. Handlers added later win, so a hold comes after the defaults it overrides. To hold a request made during a user action, add the hold after the render and before the click.

### Guidelines

- Spy only on modals another package owns (`clerk.openUserProfile`, `openCreateOrganization`) with `vi.spyOn(clerk, ...).mockImplementation(() => {})`. Do not mock Clerk hooks or Mosaic modules.
- Never assert a controller's state or a prop.
- Popovers and dialogs run exit transitions, so wait for them to go: `waitFor(() => expect(...).toBeNull())`.
- Live regions such as `Card.Banner` are always mounted, so wait for an alert's text, not the alert: `waitFor(() => expect(query.alert()).toHaveTextContent(...))`.
- Control time instead of waiting it out. Do not raise a `waitFor` or `findBy*` timeout; hold the request or poll with `holdRequests()` and release it when ready.
- One `describe` per user task, so the file reads like the feature's spec.

### Clerk behaviors worth knowing

- `setActive` only touches the session when the document has focus. The setup focuses the window, so do not blur it by accident.
- clerk-js treats a 422 from a session touch (`setActive`, focus) or a token request as unauthenticated and refetches the client. Answer those with 400s, which `holdRequests(...).fail()` sends. Form errors on other endpoints are real 422s (a wrong password or code).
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
