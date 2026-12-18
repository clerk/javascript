# Features

Read this when you add a feature, or a file to one. It covers the model → controller → view split, the files a feature is made of, and how a wrapper composes them; each layer's own rules are in [Models](models.md), [Controllers](controllers.md) and [Views](views.md).

Worked example: `src/features/reverification/` (model, controller, view, types, messages, wrapper and a feature test).

## Rules

- Before you add a feature, check `packages/ui/src/components/` for a legacy version. If one exists, this is a migration: read [Migration](migration.md) first.
- Only a `*.model.ts(x)`, or a shared Clerk-reading hook in `src/hooks/` (`useMosaicEnvironment`, `useMosaicRouter`, `useMosaicSupportEmail`), imports Clerk hooks or calls Clerk resource methods.
- What crosses each boundary is plain data: no Clerk resource reaches the controller, and no machine snapshot reaches the view.
- A feature's machine lives in its `*.controller.ts(x)`, not in `src/machine/` and not in a `*.machine.ts`.
- Import from source paths inside `packages/mosaic`, never from the published `@clerk/mosaic/<kind>/<name>` subpaths.
- A flow is tested as a whole, not per layer ([Testing](testing.md)).

## The layers

Read the split as _where the data comes from_ (model) → _what the user is doing to it_ (controller) → _what that looks like_ (view); the one-paragraph summary is in [AGENTS.md → Layers](../AGENTS.md#layers-in-one-paragraph). A machine is not a layer. It is one of two ways a controller holds its state, chosen by the interaction's complexity ([Controllers → Which one holds the state](controllers.md#which-one-holds-the-state)).

## File shape

A feature lives in `src/features/<feature>/`, one file per role, each prefixed with the feature name. Use `.ts` unless the file renders JSX.

| File                         | Holds                                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------ |
| `<feature>.model.ts(x)`      | The Clerk adapter                                                                                |
| `<feature>.controller.ts(x)` | Local state, a machine if it has one, and action wrapping                                        |
| `<feature>.view.tsx`         | Rendering only                                                                                   |
| `<feature>.tsx`              | The composition wrapper                                                                          |
| `<feature>.types.ts`         | The public props type, and the data contract the model and view share                            |
| `<feature>.messages.ts`      | Every string the feature renders ([Views](views.md#where-the-strings-live))                      |
| `<feature>.layout.ts`        | Pure derivation, such as which affordance goes in which slot                                     |
| `<feature>.routes.ts`        | The route table of a flow that owns its routes, and the pure rules over it (`sign-up.routes.ts`) |
| `<feature>.utils.ts`         | Pure helpers                                                                                     |
| `<feature>.styles.ts`        | `stylex.create` atoms ([StyleX](stylex.md))                                                      |
| `<feature>.skeleton.tsx`     | The loading placeholder ([Skeletons](skeletons.md))                                              |
| `<name>.dialog.tsx`          | A dialog the view opens, when it would crowd the view file                                       |

`*.types.ts` holds the contract so that neither the model nor the view owns it, and the two cannot drift.

It also holds the feature's public props type, `<Feature>Props`, and the JSDoc of each prop it declares. A customer reads one file to see everything the component takes. The model, view and wrapper take what they need from it with `Pick<FeatureProps, 'signInUrl' | 'hidePersonal'>`; they don't declare public props of their own. A prop that `@clerk/shared` also declares keeps its type (`ClerkProps['signInUrl']`) and gets its JSDoc here, unless the shared JSDoc already fits, in which case the props type picks it whole with `Pick<ClerkProps, 'signInUrl'>`. `src/ui.ts` exports the type straight from `<feature>.types.ts`. A props type that several features share, such as the API keys page options, lives in the `.types.ts` of the feature that owns that surface.

The other folders under `src/` are named for what they hold; `src/components/` has one folder per component and nothing else. Shared helpers are in the table in [AGENTS.md](../AGENTS.md#reuse-before-you-write), and test helpers are under `src/__tests__/`.

## Composition

Two shapes, chosen by whether the slice fetches its own data.

- **A wrapper composes the layers** when the slice is a connected component. It calls the model, hands it to the controller, branches on `status`, and renders the view with the rest (`src/features/switcher/switcher.tsx`). `loading` renders the caller's `fallback`; `hidden` renders nothing, because signed out is an answer, not a wait.
- **A view owns its controller** when the slice is a leaf that takes its effect as a prop. There is no model: the Clerk call arrives from whoever renders it (`UserProfileUsernameRowView` calls `useUserProfileEditUsernameController` with its `onSubmit`).

Either way, the controller never imports Clerk, and its effects arrive as injected plain functions.

## A flow with several screens

A flow with a screen per route, such as sign-up, keeps one model and gives each screen a folder (`src/features/sign-up/`). How the screens are wired is in [Mount the screen](internals/sign-in-sign-up-flow.md#mount-the-screen).

- **The model returns a group per screen,** plus the groups the flow shares. Each screen takes its group whole.
- **A screen's folder** is `<feature>-<screen>/` and holds that screen's controller and view (`sign-up-verify/`).
- **The flow controller keeps what outlives a screen,** such as the route, the next step and finishing.
