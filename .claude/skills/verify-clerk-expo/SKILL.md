---
name: verify-clerk-expo
description: Drive @clerk/expo and @clerk/expo-native-components in the expo-native test app on an iOS simulator or Android emulator against a throwaway Clerk instance and capture screenshots, video, and logs as PR evidence.
---

# Verify Clerk Expo

Run `integration/expo-native/bin/control-clerk-expo --help` (and `settings <prefix>`) for commands, flags, exit codes, and config leaves. Read `integration/expo-native/specs/features/<feature>/*.e2e.ts` and `integration/expo-native/specs/native.ts` directly for existing flows, testIDs, and helpers.

## Machine setup

- Node `>=24.15`, `ffmpeg`, `simslim`, a booted-once clean iOS template simulator named `"Clerk Verify Template iOS"`, and a Clerk Platform API credential (`MOBILE_VERIFICATION_PLATFORM_API_KEY`, `*_FILE`, `*_REFERENCE`, or cloud proxy credential).
- Start with `doctor` (or `doctor --live` for remote runners). On a machine with no local simulator/emulator, pass `--backend remote`.
- Rebuilding `@clerk/shared` also requires rebuilding `@clerk/clerk-js` because `@clerk/clerk-js` bundles it. Do not run `pnpm --filter @clerk/expo build` while Metro is running for a local dev client.
- Keep device animations enabled at default speed; wait on the target screen instead of disabling animations.

## Writing and running specs

- Sign-in and sign-up changes must drive the real form; other screens may use `host.launch({ signedInAs })`.
- Call `host.launch()` after `host.useSettings()` so Android native screens read the updated launch-time settings.
- Use `host.fill(locator, user.password!)` for native inputs (never pass `user.password` anywhere else) and `host.tap` / `host.back` inside `host.evidence` blocks.
- Keep at least one exact assertion on an identifier or visible text in every committed spec. Promote a spec from `specs/explored/` to `specs/features/` for behavior changes, not wording or appearance tweaks.
- New test-app screens go in `integration/templates/expo-native/screens/destinations.ts`, `verify/VerifyHost.tsx`, and `homeLinks` in `specs/native.ts`. The verify home also exposes signed-out and signed-in fault buttons (`verify.fault.*`) for dropping client fetches.
- Committed specs cannot reach a few states without an uncommitted local patch (for example support email, empty `updateUrl`, `updateRequiredViewEnabled={false}`, missing `expo-application`, production-only SSO host checks, or browser-launched SSO). Never commit a local patch; disclose it in the PR description.

## Evidence and PR order

- Choose either screenshots (still UI) or video (flows and motion), never both; explain if asked for both.
- Order of operations: run before and after -> open draft PR (`gh pr create --draft`) -> `attach` (with `--before <run-id>`) -> `down` -> verify the evidence table in the PR description matches the diff -> `gh pr ready <n>`.
- In Claude Code cloud sandboxes where `gh` GraphQL calls are blocked, use `gh api` REST endpoints for PR creation/editing and see `references/remote.md`.

See [references/remote.md](references/remote.md) for remote GitHub Actions runners and cloud sandbox quirks, and [references/instances.md](references/instances.md) for throwaway instance settings and Platform API limits.
