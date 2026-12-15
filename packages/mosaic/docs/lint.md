# Lint

Read this when a lint rule fires in `packages/mosaic`, or before you add a disable directive. It covers how to respond to a complexity warning and how to write a disable; the rules themselves are in `oxlint.config.mjs`.

Mosaic runs Oxlint with stricter rules than the rest of the repo. Lint with `pnpm lint` from `packages/mosaic`.

## Rules

- Do not extract a helper, introduce a machine, or turn a component into a hook only to lower a lint score or work around React's children typing. An abstraction must clarify a responsibility or hide useful complexity.
- Every disable directive in `src` needs a `-- reason` (`require-description`). Write why the rule does not apply here, not what the code does; it is what a reviewer judges. The reason is not a code comment, so the no-comments rule does not apply to it.
- This guide does not authorize a suppression. When complexity is inherent, keep the logic together and explain the tradeoff in review.

## Custom rules

Mosaic's own rules live in `lint/rules/`, one rule per file with its test next to it (`<rule>.ts` and `<rule>.test.ts`). Oxlint loads them through `lint/plugin.ts` under the `mosaic/` prefix. To add a rule, add the file and its test, register it in `plugin.ts`, and turn it on in `oxlint.config.mjs`. Run the rule tests with `pnpm vitest run --project lint-rules` from `packages/mosaic`; `pnpm test` includes them.

### Reading direction

`mosaic/no-dom-direction` checks production primitives for direction reads from computed styles, inline DOM styles and `dir` attributes. It follows local aliases, browser globals, DOM queries, explicitly typed elements and typed React element refs; unrelated data properties and other computed styles remain valid. It does not perform whole-program type analysis or follow arbitrary wrapper functions, so [Reading direction](headless.md#reading-direction) still applies beyond the forms lint recognizes. A justified DOM-edge exception uses the existing disable-with-reason convention; `canScrollToward` uses one because drag boundaries depend on the scroll container’s physical CSS geometry.

### Logical CSS and centering

`mosaic/no-physical-properties` checks direct StyleX style objects and inline object spreads. It does not follow saved style objects, imported helpers or dynamic property names. Passing lint does not prove an RTL layout is correct.

Automatic property renames stop at unknown spreads, computed keys, conflicting logical declarations and horizontal transforms. A logical 50% anchor with a horizontal transform needs a matching opposite translation under the same conditions, using a standalone `:dir(rtl)` override. Individual CSS transforms and unrecognized transform expressions require review. Conditional anchor and transform branches are checked conservatively rather than evaluated together. The rule does not model the CSS cascade, writing modes or arbitrary selector semantics. Prefer symmetric insets with auto margins for a centered indicator, as in `src/components/radio/radio.styles.ts`.

### Class composition

`mosaic/no-classname-clobber` checks directly visible class sources in JSX. It does not trace saved prop bags, local aliases, copies, destructuring, conditional spreads or arbitrary helpers, and does not inspect object construction. Passing this check does not prove every caller class survives. It also leaves `style` overwrites and `xstyle` ordering unchecked. The composition contract and why render sources need merging remain in [Theming → Composing a part](theming.md#composing-a-part).

## When `sonarjs/cognitive-complexity` fires

The limit (15) flags code worth a second look. It is not a score to game.

1. Simplify in place first: return early, replace branch chains with a lookup table, remove nesting.
2. Extract a helper only when it names a real concept a reader would look for. Logic spread across helpers that only make sense together is harder to follow than one longer function.
3. If the complexity is inherent and the function reads best as one unit, disable the rule on that function with a reason:

   ```ts
   // eslint-disable-next-line sonarjs/cognitive-complexity -- One pass over the keyboard event; each branch handles a separate key.
   ```
