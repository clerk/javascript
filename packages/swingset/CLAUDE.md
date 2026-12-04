# `@clerk/swingset`

- **Story & MDX authoring rules**: read `packages/mosaic/docs/documenting-components.md`.
- **No tests in Swingset**: do not add unit tests or test-only options/exports to stories or fixtures; behavior tests belong in `packages/mosaic`.
- **Chaos mode (`src/lib/chaos.ts`)**: wrap new fixture seed data with `useChaosFixture(data, toChaos)`. Never stretch copy with filler — pick realistic long values a user would actually enter. Built-in UI copy stays English.
