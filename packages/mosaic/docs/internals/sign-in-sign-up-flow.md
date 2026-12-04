# Sign-in and sign-up flow

How sign-in and sign-up decide which screen to show, from the step FAPI says comes next. Paths are relative to `packages/`.

## The model

FAPI tracks which requirements are outstanding and whether a code has been sent. When several sign-up requirements are outstanding, the shared client picks which one comes next. Mosaic maps the step to a screen and owns the routes, layout, copy, and when to send a code.

Today FAPI sends `status`, `missing_fields` and `unverified_fields`, not a step. Until it sends `nextStep`, `getSignInNextStep` and `getSignUpNextStep` in `shared` compute it from those fields (see [Bridge](#bridge)).

Sign-up's `continue` screen asks for what FAPI lists in `missing_fields`, not for what the instance's settings would require, so the client never re-derives a rule FAPI already applied (`continueFields` in `mosaic/src/features/sign-up/sign-up.utils.ts`). A missing email, phone or username that FAPI also lists in `optional_fields` is a choice, so the form asks for one of them, with the email/phone switch when both are allowed. An email or phone FAPI lists in `unverified_fields` stays on the form, prefilled, so Edit on a verify screen reached from `continue` has an address to change. FAPI drops the old verification whenever an update sends the address, changed or not, so the verify screen sends a new code. Requirements another step owns, such as `enterprise_sso`, don't appear. A missing `oauth_*` provider shows that provider's button, and only the missing ones, since another provider can't satisfy it; the user links the rest from their profile. When FAPI lists a requirement `continue` can't ask for, such as a provider that can't sign the user in, the step is `unknown` and the user sees Start over instead of a form that can't finish. A sign-up that must verify its email on an instance that enables the email link is `unknown` too, until the link screen is built; `ui` shows its link card there (`ui/src/components/SignUp/SignUpVerifyEmail.tsx`). `start` has no sign-up yet, so it reads the instance's settings.

There is no step machine and no local copy of the step. What the step can't say lives in the route, such as the factor the user picked in `factorOne`'s `:factor` param, or whether a sign-up verify screen was reached from `continue`.

## Pick the screen

The route and the step can disagree: the user went back, opened an old link, or the sign-in reset. A route the step allows stays. Any other route is replaced with the step's route, so the screen and the route never drift. `unknown` shows "Start over" on whatever route it's on.

```tsx
const { step } = model;
const { route } = useRouterScope(signInRoutes, { routing, path, root: 'start' });
const shown = step.type === 'unknown' ? undefined : allowedRoute(route, step) ? route : routeFor(step);
```

The flow's `*.routes.ts` exports this rule as one function, so the controller and the unit test share it (`correctRoute` in `mosaic/src/features/sign-up/sign-up.routes.ts`). Sign-up's also takes the session override and reads the step only when the override is `none` ([Routes and steps](#routes-and-steps)). No route means "Start over".

- `routeFor(step)` returns the step's route, from the lists below. Sign-up's also takes the current route, so a verify step reached from `continue` stays under it.
- `allowedRoute(route, step)` is `true` for `start`, for the step's own route, and for `continue` while sign-up verifies, so the user can edit a field. `complete` and `transfer` have no route, so they allow any route: the current screen stays up while `next` runs, and shows the error if it fails.
- The component that owns the route table computes the screen during render, and passes the route shown to `useRouteGuard`, which replaces a route the step does not allow so the stored route never keeps it. It is a guard, not a route table that changes with the step: the route exists, the flow is just not ready for it.
- This runs once the model is `ready`, and after Clerk loads there is always a step. Until then the scope gets `ready: false`, so a starting route like `factor-one` isn't reset to `start`.

## Mount the screen

Sign-up renders one component per screen, so the route decides what is mounted (`SignUpView` in `mosaic/src/features/sign-up/sign-up.view.tsx`). Sign-in has no controller yet.

- `useSignUpController` sits above the screens and holds what outlives one: the route and its guard, the next step, finishing and Start over. It also creates the details form through `useSignUpDetailsController` (`sign-up-details/`), so `start` and `continue` render that one form. A form above the screens does not clear when a screen goes, as `ui`'s does, so the controller clears it: Edit on a verify screen clears the password before the form shows again, and a finished sign-up clears every field, so the next person on the device sees an empty form. The password stays while an activation that failed can still be retried from that screen. It lives nowhere else.
- Each screen has a folder that takes its group of the model (`sign-up-details/`, `sign-up-verify/`, `sign-up-restricted/`), as [Features → A flow with several screens](../features.md#a-flow-with-several-screens) describes.
- A screen with work to do on arrival owns its controller. `SignUpVerify` holds the code machine and sends the code when it mounts on a step with `sent: false`. A submit, a reload and a redirect all arrive that way. It reads `sent` only then. FAPI fails a verification after three wrong codes and expires an old one, and both read as `sent: false` while the screen is open. The screen sends nothing for them until the user presses Resend, as `ui`'s code card does: a code sent on its own would give the user three more tries without their asking. A screen that runs a controller reaches the view as a slot the wrapper builds, as the profile section's `nameAction` does, so `SignUpView` renders plain props only.
- `SignUpVerify` takes the sign-up's id as its `key`, so a new sign-up never reuses the last one's screen.
- A screen another feature owns arrives as a slot. The wrapper runs the task's model once, passes it to `TaskChooseOrganizationContent` (the task without its card), and tells the controller whether the task has loaded. The view mounts the slot on the task route.
- A screen that is not a route sits on top of one. `restricted` and `waitlist` replace `start`, `alternativePhone` replaces `start` while the user has picked a phone channel such as WhatsApp there, `actionBlocked` replaces `start` and the Protect routes, and `startOver` replaces any route. A route whose screen is not built yet (`enterpriseConnections`) shows `startOver`.
- The channel `alternativePhone` shows is state in `useSignUpDetailsController`, not a route. The user picks it on the start form before any sign-up exists, the screen edits that same form, and no step `getSignUpNextStep` returns leads to it, so there is nothing for a route to restore. Use another method on that screen and Edit on the code screen both clear it.

## Move on after a submit

The model makes the Clerk call and returns the next step. The methods return `{ error }` instead of rejecting, so the model throws it for `save` and the controller's error owners. The controller passes the step to `next(step)`.

```ts
submitPassword: async (password: string) => {
  await save(async () => {
    const { error } = await signIn.password({ password });
    if (error) throw error;
  }, ['password']);
  return getSignInNextStep(signIn);
},
```

- `complete`: the model's `finalize()`, then leave the flow for the after sign-up URL, which honors `redirect_url` and the redirect query params (`clerk.buildAfterSignUpUrl({ params })`). Creating the session clears the sign-up. Sign-up renders the model it left from while `finalize()` runs, and after it until a task that continues in the flow has its data loaded, so the task replaces the screen with no skeleton between them. It keeps the action pending throughout, the way the switcher holds its `frozenModel` ([Controllers → Wrapping actions](../controllers.md#wrapping-actions)). Once the hold ends with the session signed in, the flow is over: if the host keeps the component mounted, it renders nothing. In a modal, don't `close()` when the flow leaves: `finalize()`'s navigation is the last write and takes the modal with it.
- `transfer`: sign-up transfers only an OAuth account that already has a user. The OAuth return transfers it before a step reaches `next` ([Entry actions](#entry-actions)), unless a Protect check comes first. Then the Protect screen passes `transfer` to `next`, which runs the return's completion again and shows the loading screen while it does. Sign-in's transfer is planned: the model's `transfer()` will call `signUp.create({ transfer: true, unsafeMetadata })`, then `next` with the sign-up's step; a sign-in with sign-up built in holds the sign-up routes under `create/`, otherwise it leaves for the sign-up page.
- `unknown`: nothing. The screen already shows "Start over".
- `blocked`: sign-up's `create`, the Protect proof's `resolve` and the invitation's `redeemTicket` resolve with it, not a step, when FAPI answers `action_blocked`. The OAuth return's `completeReturn` resolves with it when FAPI stored that error on the external account, and `sso` resolves with it from `start`. From `continue`, `sso` rejects and the error shows inline, as `update`'s does. The controller keeps the details for this mount and shows the notice in place of `start` or the Protect route. The notice is not read from Clerk's sign-up error, which outlives the component, so a remount shows the form again, as `ui`'s card error does.
- Anything else: `go(routeFor(step))`.
- An error from `finalize()` or the transfer stays on the current screen until the user leaves it, so Edit clears it. After an invitation that completed on redemption, that screen is `start` ([Entry actions](#entry-actions)). A sign-up that is already complete skips the request and returns `complete`, so entering the code again, or pressing Continue again on `start` or `continue`, runs `finalize()` again. Sending the request again would fail: the user now exists, so FAPI answers `form_identifier_exists`.

## Routes and steps

Each flow owns one route table through `useRouterScope`. Paths match `ui`'s, so links carry over.

Sign-in:

- `identifier` → `start`
- `protect` → `protectCheck`
- `first_factor` (`strategy`, `sent`) → `factorOne`
- `second_factor` (`strategy`, `sent`) → `factorTwo`
- `client_trust` → `clientTrust`
- `new_password` → `resetPassword`

Sign-up:

- `start` → `start`
- `protect` → `protectCheck`, or `continueProtectCheck` when reached from `continue`, where `SignUpProtect` runs the challenge through shared `runProtectCheck` when it mounts. It takes the challenge token as its `key`, so a chained or reissued challenge remounts it and runs again. The controller keeps the expired-reload count above it, so the cap holds across those remounts. A blocked proof shows `actionBlocked`. A check that completes the sign-up keeps the screen busy while `finalize()` runs. After a failed `finalize()` no challenge is left, so Try again runs `finalize()` again. The host must not load the legacy Clerk UI (`prefetchUI={false}` on the provider), because clerk-js otherwise opens its own Protect modal for the same check and this screen never renders (`__internal_openProtectCheckModal` in `clerk-js/src/core/clerk.ts`, called from `clerk-js/src/core/protectCheckGate.ts`)
- `enterprise_sso` → `enterpriseConnections`, which goes straight to the IdP unless there are several connections to pick from
- `verify_email` (`target`, `sent`) → `verifyEmail`, or `continueVerifyEmail` when reached from `continue`
- `verify_phone` (`target`, `sent`) → `verifyPhone`, or `continueVerifyPhone` when reached from `continue`
- `fields` (`fields`) → `continue`

The step is the sign-up resource's and says nothing about the session. The model returns the session beside it as `session`: `none`, `activating` while `setActive` runs and Clerk reports no session, `task` (`key`) for a pending task sign-up shows in its own card, or `active`. A task the application gave a URL in `taskUrls`, or one sign-up has no screen for, is `active`, not `task`: the flow leaves for its URL.

The controller passes the session to `sessionOverride` (`features/auth-flow/auth-flow.utils.ts`, shared with sign-in) with the three facts only it holds: the session when the component mounted, where its `finalize()` is (`idle`, `running`, `failed` or `succeeded`), and whether the route is one only a signed-out visitor sees. The override is decided before the step is read, so an unfinished sign-up left on the client cannot override it:

- `none`: the step picks the route, as listed above. This is also the override for a visitor who arrived signed in, in multi-session mode, so `start` shows and the user can add an account.
- `task` → `taskChooseOrganization`: only the task route is shown, so a visit to `start` with the task pending moves to it, and the task shows its skeleton until its data loads.
- `hold`: keeps the current route and screen, pending. It covers `finalize()` running, the session activating before this flow has finished, and a task after a sign-up whose data has not loaded.
- `leave`: the visitor arrived signed in, in single-session mode. Sign-up leaves for the task URL or the after sign-up URL and renders nothing, as `ui`'s `withRedirectToAfterSignUp` does.
- `done`: the session this flow created is signed in, or the task the visitor arrived with is finished. Sign-up renders nothing. Once this flow has finished, a session that goes away is `done` too, not `hold`: that is a sign-out, not this flow's activation, and `ui` renders nothing while Clerk reports no session (`withCoreSessionSwitchGuard`).

A session that another tab signs in while the form is open depends on the route, in single-session mode. On `start`, the Protect check and the enterprise connections route it is `done`: the screen goes and nothing navigates, as `ui`'s `withRedirectToAfterSignUp` does on `SignUpStart`, `SignUpProtectCheck` and `SignUpEnterpriseConnections` once they have mounted. A Protect check still running then keeps running, and `next` drops its result, as `ui`'s `useProtectCheckRunner` drops it on unmount, so a late completion neither shows the flow again nor activates the sign-up's session. On any other route it is `none`, so a sign-up already under way can finish; `ui` puts no such guard on `SignUpContinue` or the verify screens. `isSignedOutOnlyRoute` in `sign-up.routes.ts` is that list. In multi-session mode it is always `none`, so the form stays. Each case is a row in `auth-flow/__tests__/auth-flow.utils.test.ts`.

Back from a sign-up verify screen goes to the details route above it: `continue` for the two nested routes, `start` for the others (`detailsRouteFor`).

`identifier` and `start` are what Mosaic shows before the resource exists; a sign-in with no status and a sign-up not yet created both return them. `sent` means a code or link is out, so a reload on the same `:factor` doesn't send another. Picking a different factor always sends, because `sent` can't tell two targets with the same strategy apart (see [Bridge](#bridge)).

With no `:factor`, `factorOne` starts on the factor `ui`'s `determineStartingSignInFactor` picks (`ui/src/components/SignIn/utils.ts:76`). That rule moves to `shared` so both use one copy.

## Back, forward and reload

- FAPI's state changes only on submit. A route the step doesn't allow is replaced with the step's route.
- Back to `start` shows the identifier form; submitting it creates a new sign-in. Forward to `factorOne` still works.
- Reload on `factorOne` keeps the picked factor (`:factor`) and sends no second code (`sent`). Reload on a sign-up verify route sends a code only when `sent` is false, and starts the resend countdown either way, as `ui`'s code card does.
- Virtual routing has no history: a remount starts at `start`, and FAPI's state is kept.

## Entry actions

Sign-up redeems invitation tickets and completes OAuth returns. The other entries are planned. The controller records why the visitor arrived when sign-up opens (`arrival.intent`), and that intent picks the activity machine's first state. Each entry is that state's `invoke`, which calls the model callback and then `next(step)`, so it runs once.

- Ticket:
  - Read once and held. The `SignUp` wrapper reads the ticket from `__clerk_ticket` or `__clerk_invitation_token` once, when it mounts, and holds it in state, as `ui`'s `SignUpStart` holds it in its form state (`ui/src/components/SignUp/SignUpStart.tsx:121-124`). The model takes the ticket as an option and does not read the URL. The state lives in the wrapper because a model holds no React state ([Models](../models.md)). Forgetting the ticket clears that state and removes the parameters (`forgetTicket` in `mosaic/src/features/sign-up/sign-up.model.ts`).
  - Redeem once per visit. Sign-up redeems the ticket with `signUp.ticket({ unsafeMetadata })` and shows the loading screen while it redeems. It redeems every time it opens on `start` holding a ticket, or when the route guard sends it there, as `ui`'s `SignUpStart` does every time it mounts. It redeems only when the session override on arrival is `none`. A visitor who arrives signed in, in single-session mode, or with a task pending sends nothing, because `ui` wraps `SignUpStart` in `withRedirectToAfterSignUp` and `withRedirectToSignUpTask`. No sign-up already on the client stops the redemption, not even an earlier invitation's. FAPI redeems a ticket again until its invitation is accepted. The machine's `redeemingTicket` state runs the redemption once per mount, so StrictMode can't redeem it twice. A failed redemption shows its error on `start` and forgets the ticket, so `start` then works as a normal sign-up. On an instance that is not public, that is the restricted or waitlist notice with the error. A blocked redemption forgets the ticket too and shows `actionBlocked`.
  - The controller forgets the ticket after a failed redemption. The model's `redeemTicket` calls FAPI and returns or throws the result, because what is shown belongs to the controller ([Models](../models.md)). The machine renders its move to `redeemFailed` synchronously, and React state does not. So the controller's `redeemTicket` calls the model's `forgetTicket` inside `flushSync` before it rethrows (`mosaic/src/features/sign-up/sign-up.controller.ts`). Without that, `start` shows for one frame with the ticket still held. In restricted mode that frame is the form instead of the notice. After an unfinished invitation it is the earlier invitation's locked email. The screen can't be derived from `redeemFailed` instead, because the model reads the held ticket before the controller runs. A blocked redemption forgets the ticket in the same flush that shows `actionBlocked`.
  - Finishing forgets the ticket without a flush. `finalize()` forgets it inside the `finalizing` state's `invoke`, before the machine publishes that state. A flush there would render the live model without its ticket for one commit, which is the restricted notice in restricted mode.
  - Which sign-up is the invitation's. While sign-up holds a ticket, the sign-up on the client is the ticket's (`inTicketSignUp`), as `ui`'s `hasExistingSignUpWithTicket` says (`SignUpStart.tsx:128-132`). Nothing records which sign-up a ticket created. Opening on `start` has just redeemed the held ticket, so the sign-up is its own. The email verification's strategy can't answer the question, because FAPI leaves no `ticket` verification on an invitation whose email signs up through enterprise SSO. A later visit without the ticket starts a new sign-up.
  - What `start` does meanwhile. In the ticket's sign-up, `start` updates that sign-up instead of creating a new one, so going back never drops the invitation. FAPI keeps the invitation on the sign-up from the redemption, so the update does not send the ticket again. With a ticket held and no sign-up, `start` creates one with the ticket, as `ui`'s `SignUpStart` does while its form holds a ticket (`SignUpStart.tsx:261-333`), and the ticket replaces the phone code strategy. Sign-up gets there when the app calls `signUp.reset()`. A sign-up that FAPI abandoned does not get there, because clerk-js keeps it in the `signUp` signal until it is finalized or reset (`shouldIgnoreNullUpdate` in `clerk-js/src/core/state.ts`). While sign-up holds a ticket, `start` shows the form in restricted and waitlist mode, because FAPI lets a ticket through.
  - What `start` shows follows the held ticket, not the sign-up, as `ui`'s `hasTicket` does (`SignUpStart.tsx:127-142`, `378-379`), so it stays the same after the app resets the sign-up. While sign-up holds a ticket, `start` offers no alternative phone channel such as WhatsApp. It locks the email field when the form holds an address and hides the field when the form holds none (`shared/src/internal/clerk-js/signUpFormFields.ts`). Redeeming copies the invited address into the form (`adoptInvitation`), and nothing else holds it once the sign-up is reset. So the details controller passes `hasEmail` to the model's `startFieldsFor` from the form's value, and the required checks read the fields for the values they validate. A locked email is not sent. FAPI signs up the invitation's address whatever address the request carries.
  - An invitation that needs nothing more. FAPI can answer the redemption with `complete`. The model does not pick the loading screen, so freezing the model alone would show `start` while `finalize()` runs. `FINALIZE` sent from `redeemingTicket` freezes the loading screen with the model, since arrival work has no screen of its own, and it stays up through `finalize()` and the wait for a task. If `finalize()` fails, the hold ends and `start` shows the error. `finalize()` has removed the ticket by then, so `start` shows what a visit without an invitation does, as `ui`'s `SignUpStart` does after `completeSignUpFlow` removes the parameters and its catch clears the ticket. That is a sign-up form with its sign-in link on a public instance, and the restricted or waitlist notice with the error otherwise.
  - Cleanup, and what waits for sign-in. Finishing or starting over removes the parameters. Choosing between `signUp.ticket()` and `signIn.ticket()` by `__clerk_status`, as `ui/src/components/SignIn/SignInStart.tsx` does, is sign-in's job and waits for its controller.
- Email-link return (`__clerk_status`): `verified` with a `__clerk_created_session` this client has activates that session (`clerk-js/src/core/clerk.ts:2620-2636`); any other `verified` continues by step. `transferable` and the error statuses show their own screen, as `ui/src/common/EmailLinkVerify.tsx` does.
- Redirect URLs for email links and OAuth/SAML returns will come from the router's `useReturnUrl(name, params)` (#10860). For now the OAuth return builds its callback URL by hand with a marker, described in the next entry. The marker moves to `useReturnUrl()` when that hook lands.
- OAuth return: sign-up's callback URL is the current URL plus the marker `__clerk_mosaic_sign_up=sso-callback`, the way `withUserProfileModalReturn` marks a profile return. It keeps the rest of the query, so `redirect_url` and an invitation's ticket come back with the user. `sso()` sends the after sign-up URL that honors `redirect_url` as the URL to land on after the provider. When sign-up opens with the marker, on any route, the arrival intent is `return`, so the activity machine starts in `completingReturn`: the loading screen shows from the first paint and the state's `invoke` runs `completeReturn` once. A visitor the session override sends away on arrival (`leave`) is the exception: sign-up is already leaving for the task URL or the after sign-up URL, so the return is not completed and nothing navigates twice. A transfer after a solved Protect check sends `COMPLETE_RETURN` to the same state. The ticket waits until the return is done, and the machine moves to `redeemingTicket` if sign-up is then on `start` with a ticket that isn't its own. `completeReturn` removes the marker and follows `clerk.handleRedirectCallback`'s sign-up branches on the Future API:
  - A Protect check comes first. Once it is solved, `next` gets the step that follows, so a transfer after it still runs.
  - A `transferable` account becomes a sign-in (`signIn.create({ transfer: true })`). A complete sign-in resolves with `signed_in`. Otherwise the user goes to the sign-in route its status needs, as `_handleRedirectCallback` does: `factor-one`, `factor-two`, `reset-password`, or `protect-check` when the sign-in has a Protect check. The route goes in the hash of the sign-in URL, which keeps `redirect_url`.
  - An `identifier_already_signed_in` account resolves with `signed_in` and that session's ID.
  - `next` sends `signed_in` to `FINALIZE` with `finalizeSignIn` as the activation and the loading screen frozen, so a failed activation shows its error like any other finalize error. `finalizeSignIn` lands on the after sign-in URL, and keeps a pending organization task in the card the way a finished sign-up does, as legacy's callback opens the task under sign-up (`baseUrl: signUpUrl`).
  - An external-account error removes the ticket, resets the sign-up and shows on `start`, with FAPI's message only for the codes legacy's `SignUpStart` shows and the generic error otherwise. An `action_blocked` error that carries its details resolves with `blocked` instead and shows `actionBlocked`, as legacy's `ActionBlockedCard` does. Removing the ticket keeps the invitation from being redeemed again over the error, as in legacy, where the callback URL has no ticket.
  - A sign-up FAPI finished at the provider comes back with no sign-up on the client and its session pending a task. FAPI sends a session with no task straight to the after sign-up URL, so only a pending one reaches the callback (`determineRedirectURL` in `clerk_go/api/fapi/v1/oauth/oauth.go`). A task sign-up shows in its card needs nothing here: the session override moves to it. Any other task resolves with `signed_in` and that session's ID, so `finalizeSignIn` keeps the loading screen up and leaves for the task URL, as the last sign-up branch of `_handleRedirectCallback` does with `redirectToTasks`. The step has to be `start` for this, so a sign-up that still needs something is not skipped because another session on the client has a task.
  - Anything else is `next(step)`.

  The marker is gone once the return starts, so a reload mid-return lands on `start`. OAuth is a full-page redirect only. Sign-up never passes `sso()` a `popup`, so popup OAuth (`oauthFlow: 'popup'`) is not built. An OAuth transport (`__internal_oauthTransport`) is not supported yet. `SignUpFuture.sso()` still navigates the window, so clerk-js has to honor the transport first. Sign-in-to-sign-up transfers start from sign-in, so they wait for its controller.

- `signUp.sso()` updates any sign-up already on the client, so `start` resets a sign-up that isn't the invitation's and calls `sso()` on the client's new sign-up, since the old `SignUpFuture` still points at the reset one; `continue` keeps it. On an instance with no form identifier, where `showFormFields` is false, `start` shows only the providers, without fields or the consent checkbox, as legacy does; consent then comes on `continue`. `continue` hides the providers once the sign-up has a verified external account.
- A step that is already `complete` or `transfer` on mount, such as a reload before it ran, is not handled yet: `routeFor` has no route for `transfer`, and nothing runs `complete` when sign-up mounts. The email-link return will be handled first.
- Hash params: Clerk's URL builders (`redirectToSignUp()`, `buildSignUpUrl`) put the redirect params and initial values in the URL hash, and sign-up reads only the query, so they are not read yet.

## Bridge

`getSignInNextStep` and `getSignUpNextStep` (`shared/src/internal/clerk-js/nextStep.ts`) compute the step from today's fields, and return FAPI's `nextStep` once it is sent. They can't compute three things, so FAPI must send them:

- The sign-up order. Until FAPI sends it, `getSignUpNextStep` follows `ui`'s order (`shared/src/internal/clerk-js/completeSignUpFlow.ts`): verify the email, then the phone, then collect the missing fields.
- `target` for sign-in. Nothing says which email or phone a code went to.
- `sent` per target for sign-in. `first_factor_verification` has no identification, so after a code to one email, a second email with the same strategy also reads as sent.
