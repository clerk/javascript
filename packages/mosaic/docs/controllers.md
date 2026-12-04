# Controllers

Read this when writing or changing `*.controller.ts(x)`, state machines, or pending/error/dialog/removal-focus handling. Machine/view/model boundaries, `fromPromise`, pure `assign`, and plain return shapes are enforced by `oxlint`.

## Choosing state ownership

| Need                                                               | Owner                                                                 |
| ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Single local UI toggle (e.g. open boolean)                         | `useState`                                                            |
| Async button/row action with single lock + error                   | `usePendingAction` (`src/hooks/`)                                     |
| Form values, validation, submit, field errors, success UI          | `useForm` (`src/components/form/`)                                    |
| Confirm / destructive phrase dialog (with optional reverification) | `useConfirmController` (`src/blocks/confirm/`)                        |
| Multi-step flow or mutually-constraining async states              | Machine via `setup()` (`src/machine/setup.ts`) in the controller file |

A two-state machine with one event is a boolean spelled long — do not reach for a machine until two or more states/events constrain each other.

## `useEffect` → machine mapping

- Mount async fetch → initial state with `invoke: fromPromise(...)`.
- Mount external read → `initial` function or `always` transition.
- Reactive `useLayoutEffect` → `assign` guard inside the triggering event.
- Syncing two values → one atomic transition.

## Lifecycle, dismissal & focus rules

- **In-flight dismissal**: Closing a surface hides it without abandoning an in-flight mutation. Once a surface passes the point of no return and shows an error, keep it open so the user sees the error. Cancelling reverification cancels the pending action without displaying an error (`reverification_cancelled`).
- **Frozen snapshot during `setActive`**: Hold `context.frozenModel ?? model` while `setActive` is running so the UI does not flicker mid-session-switch.
- **Multi-step flows**: Pair one machine with one `useForm`, gate transitions via `actor.can`, and route submit by current step. (Sign-in/sign-up is the exception: see [Sign-in / Sign-up Flow](internals/sign-in-sign-up-flow.md).)
- **Removal focus**: Hand `useListRemovalFocus` (`src/hooks/`) between `useConfirmController` and the list so focus moves to the next logical item after a row is removed.
- **Error mapping**: Owners resolve `ErrorDescription` via `useErrorText` and supply an `errorFallback` key for non-Clerk errors.
