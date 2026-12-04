# Models

Read this when writing or changing `*.model.ts(x)`. Clerk hook/query boundaries, React state bans, and render-clock bans are enforced by `oxlint`.

## Rules

- Return a discriminated `status` union (`'loading' | 'hidden' | 'ready'`). Keep `'hidden'` distinct from `'loading'`.
- Wait until required Clerk data is ready before emitting `status: 'ready'` so layout does not jump; use a `…Loading` field only for secondary paginated list regions that render a skeleton.
- Express capability by omitting an action callback rather than returning an `isDisabled` boolean.
- Return plain data and callbacks — never expose Clerk `*Resource` instances or format localized copy in the model. Throw raw Clerk errors (or `ClerkRuntimeError` with a code in `src/localization/errors.messages.ts`), or wrap form saves with `save()` from `src/utils/errors.ts`.
- On mutation success, update cached pages with `replaceInPages`; on failure, revalidate with `Promise.allSettled`.
- Model mutually-exclusive navigation vs modal props as a discriminated union rather than optional sibling props.

## Before the API exists

When building from a design ahead of backend/SDK support, derive row types with `Pick` from `@clerk/shared/types`, name types after future Clerk resources (not screens), keep composition in Mosaic, and supply fixture data from Swingset only.
