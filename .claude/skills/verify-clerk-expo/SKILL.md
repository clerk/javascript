---
name: verify-clerk-expo
description: >-
  Drive @clerk/expo and @clerk/expo-native-components in the expo-native test app
  on an iOS simulator or Android emulator against a real Clerk development instance,
  and attach video/screenshot evidence to a PR.
---

# verify-clerk-expo

Use `integration/expo-native/bin/control-clerk-expo` (run `--help` or `<verb> --help` for flags, JSON shapes, exit codes, and `list` for committed specs).

## Core loop

```sh
cd integration/expo-native
./bin/control-clerk-expo doctor --platform ios
./bin/control-clerk-expo up --platform ios
./bin/control-clerk-expo run specs/features/<feature>/<spec>.e2e.ts
./bin/control-clerk-expo attach <run-id> --pr <number> --video   # or --screenshot
./bin/control-clerk-expo down --platform ios
```

Add `--backend remote` when no local simulator/emulator is available.

## Policy & judgment calls

- **Sign-in choice**: Sign in through the real form when testing sign-in/sign-up changes; use ticket launch (`host.launch({ signedInAs })`) for everything else.
- **Evidence format**: Use `--video` (with `host.evidence`) for flows/animations, `--screenshot` for still/layout changes — never both. Capture `--before` + after when changing existing behavior; after-only for net-new screens.
- **Spec permanence**: Commit a spec under `specs/features/<feature>/` for behavior changes; keep one-off layout/wording proofs under `specs/explored/`.
- **Animations**: Never disable emulator/simulator animations to fix a flaky test — wait for the target screen instead.
- **Shared baseline**: Never edit `base.json` in `@clerk/internal-mobile-e2e` during unrelated work (shared across repos). On Android, the native SDK caches settings at launch so relaunch after `host.useSettings`.
- **PR ordering**: Commit → run → open draft PR → `attach` → `down` → wait until the evidence table renders in the PR description → verify description coverage → mark PR ready.
- **Unreachable states**: Never commit a test-only bypass. Apply the same uncommitted local patch to before/after local builds and disclose it in the PR description.

## Known coverage gaps (not covered by `expo-native` specs)

- **Organizations**: No native `OrganizationSwitcher`, no invitation seeding, active-org native↔JS sync verified in unit tests only.
- **Native modules**: Google Sign-In does not exercise live OAuth/ID-token exchange; biometrics does not enroll a real Secure Enclave/keystore credential.
- **Native-to-Web SSO**: `openInBrowser`, `prepareSessionTransfer`, production-only scheme/host validation, expired/used transfer redirects, and web revocation on native sign-out are unit-tested only.
- **Update required**: `Get Help` support email, empty `updateUrl`, `updateRequiredViewEnabled={false}`, and fallback screen without `expo-application` are unit-tested only.
- **UserProfileView**: `userProfileProps.customPages`, `href`, `placement`, and `customDestinations` are not yet mapped.
- **Passkeys & foreground repair**: Passkeys require real hardware; foreground repair after 3 failed fetches is unit-tested only.
