# Migration & parity audits (`packages/ui` → `@clerk/mosaic`)

Read this when migrating a legacy component from `packages/ui` into `packages/mosaic` or auditing migration parity.

## Workflow

1. **Inventory legacy behavior first**: inspect `packages/ui/src/components/` (search hidden-logic primitives and conditional branches) and capture reference screenshots via `pnpm dev:sandbox` + `scenario.setScenario`. Decide which legacy screens are distinct `Flow` steps vs error states on the same step.
2. **Share business rules, not presentation**: extract reusable domain helpers into `@clerk/shared` when both legacy and Mosaic need them, without duplicating UI layers. Keep any changes to `packages/ui` backwards-compatible for older pinned SDKs.
3. **Never bury deferrals in `// TODO` comments**: track every gap in the parity audit below.

## Parity audit

Before closing a migration, classify every legacy behavior into three buckets in the PR description (alongside a Legacy vs Mosaic screenshot comparison table):

- **Migrated**: verified in Mosaic with a feature test.
- **Deliberately changed**: explicit product/UX change with rationale.
- **Deferred**: tracked in an issue (never left as an unlinked `// TODO`).
