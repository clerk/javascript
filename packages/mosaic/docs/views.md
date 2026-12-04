# Views

Read this when writing or changing `*.view.tsx`, multi-step screens, cards, or feature copy. Layer imports, raw elements, `Card.Root`/`Flow.Root` nesting, `xstyle`, and `useMessages` formatting are enforced by `oxlint` and `architecture.test.ts`.

## Surface & `Flow` rules

- `Card.Root` owns the surface outside `Flow.Root`; shared chrome (e.g. `Card.Footer`) stays outside `Flow.Root`, while step-specific actions live in `Card.Actions` inside the step.
- Use `Flow` (`src/components/flow/`) when one screen replaces another on the same card or dialog (direction `-1` for back). Use conditionals only for loading, skeleton, or error overlays on the same screen.
- Focus transitions use `useFlowAutoFocus` on multi-step surfaces and `Dialog.Popup`'s `initialFocus` on dialogs.
- Wire card forms with `Card.Content render={<Form ... />}`. Use `Card.Description` for short explanatory subtitles and `Card.Content` for body controls/lists.
- Mount `Confirmation` / `Destructive` once per trigger for single actions, or once at list level with a payload for row actions.

## Copy (`*.messages.ts`)

- Message keys are public API: mirror the screen hierarchy, avoid a catch-all `common` root, and use `rich` markup tags instead of passing raw JSX into `fill` values when copy needs inline links/emphasis.
