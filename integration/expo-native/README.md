# @clerk/expo end-to-end tests

`e2e.config.ts` and `specs/` form a standalone [e2e](https://github.com/tester-army/e2e) project. The CLI in `bin/` and `src/` wraps it for PR verification (see `.claude/skills/verify-clerk-expo/SKILL.md`), and `test/seam.test.ts` ensures `specs/` never imports the CLI.

## Run a spec by hand

Requires Node `>=24.15`, Xcode with a booted iOS simulator (or Android SDK with a running emulator), and a Clerk development instance configured like `src/core/instances/base.json` in `@clerk/internal-mobile-e2e`.

```sh
cd integration/expo-native
npm ci
node src/fixture.ts ios # or android
export CLERK_E2E_PLATFORM=ios
export CLERK_E2E_DEVICE=<booted simulator UDID or emulator serial>
export CLERK_E2E_APP_PATH=<path printed on the last line of fixture.ts>
export CLERK_PUBLISHABLE_KEY=pk_test_...
export CLERK_SECRET_KEY=sk_test_...
npx e2e run specs/features/custom-flow-sign-in/complete.e2e.ts
```

For a dev client instead of a standalone build, run `integration/expo-native/bin/control-clerk-expo up --platform ios`, set `CLERK_E2E_APP_PATH` to the `.app`/`.apk` under `.verify/builds/`, and set `CLERK_E2E_DEV_SERVER=http://localhost:<port>` from the `metro` line.

## Caveats when running by hand

- Env var validation lives in `specs/support/inputs.ts` of `@clerk/internal-mobile-e2e` (device names, phones, and `pk_live_`/`sk_live_` keys are refused).
- Specs that call `host.useSettings` or `host.useMinimumAppVersion` fail without the CLI's Platform API stand-in; run those through `bin/control-clerk-expo run`.
- Seeded test users are not deleted automatically (development instances cap at 100 users), and a by-hand run leaves the `agent-device` daemon and iOS runner alive until you run `npx agent-device daemon stop --clean`.
- Run `npm test` and `npm run typecheck` inside `integration/expo-native` to verify CLI and spec-invariant unit tests with no device, key, or network.
