# AGENTS.md — `@clerk/mosaic`

Rules for `packages/mosaic`, on top of the repo-root `AGENTS.md`. Most structural, layer, StyleX, motion, and naming invariants are enforced by `pnpm --filter @clerk/mosaic lint` and `pnpm --filter @clerk/mosaic test`.

## Principles

1. **Clerk stops at the model.** Models (`*.model.ts(x)`) read Clerk hooks/queries and return plain data, callbacks, and `status`. Controllers (`*.controller.ts(x)`) own interaction state, pending/confirm/form/error handling. Views (`*.view.tsx`) render plain props.
2. **Reuse, then ask.** Check `src/hooks/`, `src/utils/`, `src/blocks/`, `src/components/`, and `src/machine/` before writing local state, error, focus, or animation plumbing.
3. **One owner per concern.** Busy state, error copy, strings, and tokens each have one source of truth; derive everything else from it.
4. **Test what the user sees.** Test flows once from fake FAPI in to screen out at the boundary that owns the behavior.

## Scope of a change

- Rules apply to everything you add or rewrite. Existing code that differs may predate a rule — do not copy it as precedent. Fix small deviations in touched files and note what you left in the PR.
- If code contradicts a rule here, stop and ask which is right, then fix the loser in the same PR.

## When nothing fits: ask first

Before inventing a one-off pattern or changing a shared helper's signature/semantics (`src/hooks/`, `src/blocks/`, `src/components/`, `src/machine/`), stop and tell the user:

1. The problem in one sentence.
2. Which shared helpers you checked and why each does not fit.
3. The shape you propose (new shared helper, change to existing, or local one-off).

## Shaping a fix

- **Fix the owner, don't wrap it.** Fix bugs in shared helpers and their tests instead of wrapping or spreading their return values in one caller.
- **One source of truth for busy.** Derive `isDisabled` from the owning machine, `usePendingAction`, or `useForm` rather than mirroring into a second lock.
- **Handle staleness through lifecycle.** Remount via React `key` on new identity instead of threading run IDs or `AbortSignal`s through model/controller/machine.
- **Ship shared changes separately** unless the user asks to bundle them with the feature PR.
- **Extend contracts with an options object** (required fields when every caller has them), **pass shared results whole** (pass `form`, not renamed fields), and **keep controller state off model types**.
- **Never game `sonarjs/cognitive-complexity`.** Do not extract meaningless helpers or machines solely to lower a lint score; simplify in place or disable with a `-- reason` explaining why complexity is inherent (exempt from the no-comments rule).

## Task guides

Read only the guide matching your task (paths relative to `packages/mosaic`):

- Features & composition → [Features](docs/features.md)
- Models & API-first design → [Models](docs/models.md)
- Controllers, machines & multi-step flows → [Controllers](docs/controllers.md)
- Views, `Flow`, cards & copy → [Views](docs/views.md)
- StyleX authoring & tokens → [StyleX](docs/stylex.md), [Theming](docs/theming.md)
- Motion choreography → [Motion](docs/motion.md)
- Skeletons → [Skeletons](docs/skeletons.md)
- Headless primitives → [Headless](docs/headless.md)
- Component contexts → [Contexts](docs/contexts.md)
- Testing → [Testing](docs/testing.md)
- Migration & parity audits from `packages/ui` → [Migration](docs/migration.md)
- Sign-in / sign-up FAPI bridge → [Sign-in / Sign-up Flow](docs/internals/sign-in-sign-up-flow.md)
- `*.doc.ts` agent docs → [Agent docs](docs/agent-docs.md)
- Swingset stories & MDX → [Documenting components](docs/documenting-components.md)
- Browser verification → [verify-mosaic](.claude/skills/verify-mosaic/SKILL.md)
