# @clerk/expo verification map

This directory is the maintained source for verifying the user-facing behavior of `@clerk/expo` through the `expo-native` test app in `integration/templates/expo-native`. On a local device the test app runs as a Debug dev client that loads its JS, and `packages/expo` with it, from a local Metro server. On a remote device it runs as a standalone Release build of a pushed commit, with the JS embedded. Read this index before driving the app, then use the matching feature file as the recipe. Every recipe runs through `integration/expo-native/bin/control-clerk-expo` and the specs under `specs/features/<feature>/`.

## Baseline preconditions

`SKILL.md` under Launch has the setup and the commands. These facts hold for every recipe here, on both platforms.

- The standard settings have every auth method and signed-in feature that these recipes use, except a minimum app version, which a spec sets with `host.useMinimumAppVersion`. The `settings` check of `doctor` compares the live instance with the standard file once the worktree holds an application.
- Every launch gets a new `verifyStorageScope`, so no spec inherits a session from another spec. A launch with `keepStorage: true` reuses the scope of the launch before it in the same test.
- `down` deletes this worktree's application, and with it every user and organization a run created, including users created through the sign-up form. `down --platform <p>` keeps the application while the other platform still holds a lease in this worktree. It deletes the application when the other platform holds no lease.

## Test users and sign-in

`.claude/skills/verify-clerk-expo/SKILL.md` has the rules for signing in. These are the test identities and the identifiers a spec needs.

- **Emails.** Any address that contains `+clerk_test@` is a test address. Clerk sends no mail and accepts the code below. `host.newEmail()` and `host.seedUser()` mint an address such as `maya.7c1e+clerk_test@example.com`, a first name and the run tag, new for each test of the run.
- **One-time code.** `424242` verifies every email code for a test address. Specs use the constant `CLERK_TEST_CODE`.
- **Passwords.** The standard settings require a password at sign-up. Fill it with `runPassword(host.runId)` from `@clerk/internal-mobile-e2e/specs/support/clerk`, such as `Otter-Lamp-3917`. For a password sign-in, seed the user with `host.seedUser({ password: true })` and fill the field with `host.fill(field, user.password!)`.

| Step                                        | Native AuthView (iOS identifier)                                | Custom flow (test app testID)                                          |
| ------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Email field                                 | `clerk.auth.start.identifier`                                   | `verify.customSignIn.emailAddress`, `verify.customSignUp.emailAddress` |
| Switch between email and phone              | `clerk.auth.start.identifierSwitcher`                           | none                                                                   |
| Phone field                                 | `clerk.auth.start.phoneNumber`                                  | none                                                                   |
| Continue or send code                       | `clerk.auth.start.continue`                                     | `verify.customSignIn.sendCode`, `verify.customSignUp.sendCode`         |
| Try another method on the email link screen | the `Use another method` text                                   | none                                                                   |
| Pick a method from the list                 | `clerk.auth.signIn.alternativeMethod.<strategy>`                | none                                                                   |
| Sign-in code field                          | `clerk.auth.signIn.code`                                        | `verify.customSignIn.code`, then `verify.customSignIn.verifyCode`      |
| Sign-in password                            | `clerk.auth.signIn.password`, then `clerk.auth.signIn.continue` | none                                                                   |
| Sign-up password                            | `clerk.auth.signUp.password`                                    | `verify.customSignUp.password`                                         |
| Sign-up code field                          | `clerk.auth.signUp.code`                                        | `verify.customSignUp.code`, then `verify.customSignUp.verifyCode`      |
| Close AuthView                              | `clerk.dismissButton`                                           | none                                                                   |

The iOS identifiers come from `Sources/ClerkKitUI/Components/Auth/ClerkAccessibilityIdentifiers.swift` in the clerk-ios release that `packages/expo-native-components/ios/ClerkExpo.podspec` pins. The Android names are the same, from `ClerkTestTags` in the clerk-android release that `packages/expo-native-components/android/build.gradle` pins. That release sets them as resource ids on AuthView and UserProfileView. Android specs still find native views by their text. The custom-flow testIDs live in `integration/templates/expo-native/screens/`.

## Driving conventions

- Prefer SDK identifiers on iOS and test app testIDs everywhere. `specs/native.ts` holds the per-platform locators. On Android those locators still match native Clerk views by text, including where the pinned clerk-android release has a `clerk.*` resource id.
- Look first in the native view on the spec's path: the AuthView code screen, or the profile and its `Manage account` screen. Use the `Token cache` screen for what the token cache held when the app started.

## Proof and skip reporting

- A proof is a passing `run` whose run directory holds `video.mp4`, `screenshots/`, `app.log`, and `e2e/report.json`. The video and the screenshots are the proof on both platforms.
- Name the platform and the specs you ran in the PR, and say what you did not run. If the evidence is not attached, name the run id and say why. Attach the run with `attach <run-id> --pr <n>` and `--screenshot <label>` for a still change or `--video` for behavior or a flow, with the part that shows the change inside `host.evidence`. Add `--before <run-id>` when the change is to something that exists. `SKILL.md` has the choice under Evidence.
- A spec limited to one platform reports as skipped on the other. Say which platform, and local or remote device, each proof ran on.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior, then these four required H2 sections in this order: `Sub-features`, `How to get to it (user POV)`, `Driving it with verify`, and `Gotchas`. `Driving it with verify` starts with `Preconditions:` and names the specs that prove each sub-feature. A feature file lists only entry points that a spec drives. A feature with states that no spec can reach adds an optional fifth H2, `States a spec cannot reach`, before `Gotchas`, which names each state, where the app decides it, and what it takes.

## Features

- [Native AuthView](./native-auth-view.md) covers opening, closing, and signing in through the native AuthView, preferring the email code over the email link, and its React Native logo.
- [User button and profile](./user-button-and-profile.md) covers the native UserButton, the profile it opens, the home's sign-out button, and an inline UserProfileView with `onHostBack` and a custom page.
- [Custom sign-in flow](./custom-flow-sign-in.md) covers an email code sign-in built on `useSignIn`.
- [Custom sign-up flow](./custom-flow-sign-up.md) covers an email and password sign-up built on `useSignUp`.
- [Token cache persistence](./token-cache-persistence.md) covers restoring the same session after a relaunch.
- [Native and JS session sync](./native-js-sync.md) covers a native sign-out and a native password sign-in reaching `useAuth`, `useUser`, and `useSession`, that sign-in surviving a relaunch, a second native sign-in in one process, a native sign-in whose first client fetch fails, a ticket sign-in reaching the native profile, a JS sign-out clearing the hooks, and a JS sign-out whose request fails letting another user sign in, and it lists the active organization's sync and the foreground repair as states no spec reaches.
- [Native modules](./native-modules.md) covers `useSignInWithGoogle` opening the native Google sign-in, a cancel of it on iOS, and on Android when Google's page closes, by back or by itself, and `useBiometricCredentials` reporting what its native module found on the device.
- [Update required](./update-required.md) covers the update screen for a signed-in and a signed-out user on a build below the minimum, the same session returning once the minimum is lowered, and a build at the minimum, on both platforms, and it lists the states no spec reaches.
- [Native to Web SSO](./native-to-web-sso.md) covers the test app's own screen that loads the Account Portal in a WebView with `useAuthenticatedWebView`, signed in as the native user, and a transfer refused with `feature_not_enabled` when session transfers are off, on both platforms, and it lists the states no spec reaches.

Not mapped yet: SSO through `useSSO` (no real OAuth on simulators), sign-in and sign-up in Account Portal through `useHostedAuth` from `@clerk/expo/hosted-auth`, which opens a browser that no spec drives and the test app has no button for (`packages/expo/src/hooks/useHostedAuth.ts`), opening a web page with the user signed in through `openInBrowser` from `@clerk/expo/native-to-web`, which hands a sign-in URL to the system browser that no spec reads and which the test app does not call (`packages/expo/src/native-to-web/openInBrowser.ts`), a Google or Apple native sign-in with a real account, passkeys, enrolling or using a biometric (no associated domains or Secure Enclave on the simulator), session tasks in the native views, sign-up and phone sign-in through the native AuthView (`mode` `signUp` or the default `signInOrUp`), which no spec drives, the native profile's flows past the email under `Manage account`: adding or removing an email address, a phone number, or a connected account, the `Security` screens (password, MFA, biometric credential, and deleting the account), and `Add account` and `Switch account`, which the UserButton reaches and no spec drives, an inline UserProfileView that can be dismissed, with `onDismiss` (`packages/expo-native-components/src/UserProfileView.tsx`), `useLocalCredentials` from `@clerk/expo/local-credentials` (deprecated, and it needs an enrolled biometric), the experimental offline resource cache (`__experimental_resourceCache`, `packages/expo/src/resource-cache/`), which the test app does not use, AuthView's `onHostBack` and `logoMaxHeight`, which the test app passes to no AuthView (`packages/expo-native-components/src/AuthView.tsx`), and AuthView's Android-only `enableRestoreCredentials`, which, on the first launch after Android moves the app to a new device, signs a user in silently when a signed-out AuthView in `signIn` or `signInOrUp` mode finds a restore credential and the instance has passkeys on as a first factor, and which the test app does not pass and no emulator can reach without a device restore (`packages/expo-native-components/src/AuthView.types.ts`, `ClerkSignOutDetector.kt`).

Organizations have no page, because a user of the test app has no way to reach organization UI. This holds for the native components only. `@clerk/expo/web` exports the clerk-js OrganizationProfile, OrganizationSwitcher, OrganizationList, and CreateOrganization for Expo web, but the test app runs native only. `@clerk/expo-native-components` exports AuthView, UserButton, and UserProfileView and no OrganizationSwitcher or OrganizationProfileView. The profile that the UserButton opens lists `Manage account`, `Security`, `Add account`, and `Sign out`, with `Switch account` once a second session exists, and no organization row, in the pinned clerk-ios and clerk-android releases, though the standard settings turn organizations on. The one organization screen that a native view shows is a session task in AuthView, choose or create an organization, which needs `force_organization_selection` on. The harness seeds users, sign-in tickets, and, through `host.seedOrganization`, organizations whose members hold one of the harness roles. It cannot seed invitations, so no spec can reach a choose-organization task that lists an invitation. Today such a state can be shown only with a local patch that is not committed, and the description of the pull request that shows it says so.
