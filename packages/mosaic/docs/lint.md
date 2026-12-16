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

### Localization

`mosaic/no-unlocalized-jsx` checks JSX text, standard text attributes and names ending in `Label`, `Text`, `Title`, `Placeholder`, `Description`, `Message`, `Hint`, `Tooltip` or `Summary`. The same naming convention covers local bindings, object fields (including action labels) and destructured defaults in production TypeScript. Inline copy callbacks are checked through direct returns, `if` and `switch` branches. Tests, stories, message catalogs, docs and style files are excluded.

Whitespace, punctuation, numeric content, technical props and script/style bodies are allowed. Skeleton data bindings and object fields are exempt because their text sizes hidden bones; JSX and accessible status copy in skeletons are still checked. Shared components and primitives keep their overridable standalone English fallbacks with narrow suppressions. Features own catalogs and pass resolved copy through props; adding component catalog roots to silence this rule is not a fix. Fixed product names and developer diagnostics also need a narrow suppression explaining why translation does not apply.

Names are a heuristic, not data-flow analysis. Arbitrarily named variables, imports, calls, spreads, assignments after declaration and other callback control flow are not followed. Consumer-provided text and resolved messages pass through. Review these paths and use the localization helpers described in [Views](views.md#where-the-strings-live); lint cannot prove that a value was localized or that interpolation preserves a translator's word order.

## When `sonarjs/cognitive-complexity` fires

The limit (15) flags code worth a second look. It is not a score to game.

1. Simplify in place first: return early, replace branch chains with a lookup table, remove nesting.
2. Extract a helper only when it names a real concept a reader would look for. Logic spread across helpers that only make sense together is harder to follow than one longer function.
3. If the complexity is inherent and the function reads best as one unit, disable the rule on that function with a reason:

   ```ts
   // eslint-disable-next-line sonarjs/cognitive-complexity -- One pass over the keyboard event; each branch handles a separate key.
   ```

## Token usage

`mosaic/use-style-tokens` checks statically known literals in imported StyleX `create` and `keyframes` calls, including simple local constants, spreads, direct dynamic-style return objects, pseudo-elements and nested conditional values. It covers color longhands, radii, spacing, typography, box shadows and transition timing. Diagnostics do not autofix: equal-looking defaults can have different meanings when consumers override tokens.

Zero, resets, inherited values, system colors, transparent/current color, percentages, font-relative spacing, unit line height and linear transitions remain literal. Dimensions, positions, border widths, masks and animation cadence are outside this rule: they often describe geometry or a loading indicator rather than a design scale. CSS variables and derived expressions remain supported. The rule does not validate a variable's provenance, choose a semantic token, parse shorthand CSS, or evaluate imported helpers and interpolated templates. Destructured bindings, computed property names and returns nested inside control-flow statements are not followed. Local object initializers are inspected as written; later mutations and spread overrides are not evaluated. Keep reviewing these cases using [StyleX](stylex.md#tokens-in-use) and [Motion](motion.md).

Existing off-scale values carry local, reasoned suppressions so enabling enforcement does not change their appearance. Those suppressions record design debt or a specific geometric/accessibility constraint, not a precedent for new literals. Follow the [disable rules](#rules) before adding another.
