# @clerk/expo-native-components

## 1.2.1

### Patch Changes

- Bump the bundled `clerk-android` SDK (`clerk-android-api` and `clerk-android-ui`) from `1.5.2` to `1.5.3`. See the Clerk Android release: https://github.com/clerk/clerk-android/releases/tag/v1.5.3. ([#11406](https://github.com/clerk/javascript/pull/11406)) by [@clerk-cookie](https://github.com/clerk-cookie)

- Bump the bundled `clerk-ios` SDK from `1.8.1` to `1.8.2`. See the Clerk iOS release: https://github.com/clerk/clerk-ios/releases/tag/1.8.2. ([#11420](https://github.com/clerk/javascript/pull/11420)) by [@clerk-cookie](https://github.com/clerk-cookie)

## 1.2.0

### Minor Changes

- `AuthView` accepts `unsafeMetadata`. When the flow creates a sign-up, including a sign-in that turns into a sign-up, the metadata is stored on the new user, so it is already in the `user.created` webhook. Sign-ins to an existing account don't send it. ([#11285](https://github.com/clerk/javascript/pull/11285)) by [@mikepitre](https://github.com/mikepitre)

  ```tsx
  <AuthView unsafeMetadata={{ signUpPlatform: 'ios', termsAcceptedVersion: '2026-11-18' }} />
  ```

### Patch Changes

- Bump the bundled `clerk-android` SDK (`clerk-android-api` and `clerk-android-ui`) from `1.5.1` to `1.5.2`. See the Clerk Android release: https://github.com/clerk/clerk-android/releases/tag/v1.5.2. ([#11366](https://github.com/clerk/javascript/pull/11366)) by [@clerk-cookie](https://github.com/clerk-cookie)

## 1.1.4

### Patch Changes

- `AuthView` uses `preferredEmailStrategy` for new sign-up email verifications when the instance enables that strategy for email verification. A verification already in progress keeps its current method. ([#11137](https://github.com/clerk/javascript/pull/11137)) by [@swolfand](https://github.com/swolfand)

## 1.1.3

### Patch Changes

- Fix the Android `UserButton` profile closing right after it opens when the button was tapped before the native SDK finished loading. ([#11263](https://github.com/clerk/javascript/pull/11263)) by [@wobsoriano](https://github.com/wobsoriano)

- Bump the bundled `clerk-ios` SDK from `1.8.0` to `1.8.1`. See the Clerk iOS release: https://github.com/clerk/clerk-ios/releases/tag/1.8.1. ([#11259](https://github.com/clerk/javascript/pull/11259)) by [@clerk-cookie](https://github.com/clerk-cookie)

## 1.1.2

### Patch Changes

- Stop removing the Clerk Android SDK's Kotlin standard library dependency. Gradle can now resolve the Kotlin standard library version the Clerk Android SDK requires, instead of the older version bundled with Expo and React Native. This prevents a `NoClassDefFoundError` crash at startup once the package moves to a Clerk Android SDK built with a newer Kotlin version. If your app forces an older `kotlin-stdlib` version, remove that override so the Clerk Android SDK gets the version it requires. ([#11222](https://github.com/clerk/javascript/pull/11222)) by [@seanperez29](https://github.com/seanperez29)

## 1.1.1

### Patch Changes

- Fix iOS builds that use Expo's Swift Package Manager support (`experiments.swiftPackageManager`), which failed with `Unable to resolve module dependency: 'ClerkKit'`. ([#11139](https://github.com/clerk/javascript/pull/11139)) by [@wobsoriano](https://github.com/wobsoriano)

## 1.1.0

### Minor Changes

- Add an `enableRestoreCredentials` prop to `AuthView` that turns on [Restore Credentials](https://developer.android.com/identity/sign-in/restore-credentials) on Android, so users stay signed in when they move to a new device. It is off by default and ignored on iOS. When it is on, on the first launch after the app is installed or restored onto a device, a signed-out `AuthView` in `signIn` or `signInOrUp` mode silently signs the user in with the restore credential transferred from their old device. Later launches don't try again. After a sign-in or sign-up, it creates a restore credential for the signed-in user in the background, replacing the one this device created for that user before; a device holds one restore credential, for the user who most recently signed in. Passkeys must be enabled as a first factor for your Clerk instance. On Android, whether or not the prop is set, the device's restore credential is deleted on a best-effort basis when a signed-in user signs out (including from JavaScript), is revoked, or times out from inactivity. A session that reaches its maximum lifetime keeps the credential. ([#10233](https://github.com/clerk/javascript/pull/10233)) by [@swolfand](https://github.com/swolfand)

  ```tsx
  <AuthView enableRestoreCredentials />
  ```

## 1.0.0

### Major Changes

- `@clerk/expo-native-components` is now stable at 1.0.0. Upgrade it together with `@clerk/expo`, then rebuild your app. ([#11052](https://github.com/clerk/javascript/pull/11052)) by [@wobsoriano](https://github.com/wobsoriano)

### Patch Changes

- The config plugins now load `expo/config-plugins` from your app's `expo` package instead of `@expo/config-plugins`, which they didn't declare. Prebuild no longer fails with `Cannot find module '@expo/config-plugins'` when your package manager doesn't hoist dependencies, such as pnpm with `hoist=false`. ([#11052](https://github.com/clerk/javascript/pull/11052)) by [@wobsoriano](https://github.com/wobsoriano)

## 0.5.0

### Minor Changes

- `AuthView` accepts `preferredEmailStrategy`. On an instance that offers both the email link and the email code, a sign-in that starts on an email strategy defaults to the email link. Pass `preferredEmailStrategy="email_code"` to start on the code instead: ([#11061](https://github.com/clerk/javascript/pull/11061)) by [@swolfand](https://github.com/swolfand)

  ```tsx
  <AuthView preferredEmailStrategy='email_code' />
  ```

  It applies only when the sign-in would start on one of the two email strategies and the other is available for the same email address, so a passkey or password still comes first where it does today.

### Patch Changes

- Bump the bundled `clerk-android` SDK (`clerk-android-api` and `clerk-android-ui`) from `1.5.0` to `1.5.1`. See the Clerk Android release: https://github.com/clerk/clerk-android/releases/tag/v1.5.1. ([#11060](https://github.com/clerk/javascript/pull/11060)) by [@clerk-cookie](https://github.com/clerk-cookie)

- Bump the bundled `clerk-ios` SDK from `1.7.5` to `1.8.0`. See the Clerk iOS release: https://github.com/clerk/clerk-ios/releases/tag/1.8.0. ([#11055](https://github.com/clerk/javascript/pull/11055)) by [@clerk-cookie](https://github.com/clerk-cookie)

## 0.4.10

### Patch Changes

- Log an error that tells you to update `@clerk/expo` and `@clerk/expo-native-components` together and rebuild when the app's native build doesn't match `@clerk/expo`. Native components used to render blank with no explanation in that case, including in release builds that get `@clerk/expo` through an over-the-air update. ([#11011](https://github.com/clerk/javascript/pull/11011)) by [@wobsoriano](https://github.com/wobsoriano)

## 0.4.9

### Patch Changes

- Bump the bundled `clerk-ios` SDK from `1.7.4` to `1.7.5`. See the Clerk iOS release: https://github.com/clerk/clerk-ios/releases/tag/1.7.5. ([#11009](https://github.com/clerk/javascript/pull/11009)) by [@clerk-cookie](https://github.com/clerk-cookie)

- Fix switching organizations in JS or in a native component not reaching the other side. Both now show the same active organization after a switch. ([#10988](https://github.com/clerk/javascript/pull/10988)) by [@wobsoriano](https://github.com/wobsoriano)

- Fix a custom page in the iOS `UserProfileView` closing right after it opens when the profile was shown before the native SDK finished picking up the signed-in session. ([#11003](https://github.com/clerk/javascript/pull/11003)) by [@wobsoriano](https://github.com/wobsoriano)

## 0.4.8

### Patch Changes

- Bump the bundled `clerk-ios` SDK from `1.7.2` to `1.7.4`. See the Clerk iOS release: https://github.com/clerk/clerk-ios/releases/tag/1.7.4. ([#10974](https://github.com/clerk/javascript/pull/10974)) by [@clerk-cookie](https://github.com/clerk-cookie)

## 0.4.7

### Patch Changes

- Bump the bundled `clerk-android` SDK (`clerk-android-api` and `clerk-android-ui`) from `1.4.1` to `1.5.0`. See the Clerk Android release: https://github.com/clerk/clerk-android/releases/tag/v1.5.0. ([#10938](https://github.com/clerk/javascript/pull/10938)) by [@clerk-cookie](https://github.com/clerk-cookie)

## 0.4.6

### Patch Changes

- Fix a custom page in the Android `UserProfileView` closing right after it opens when the profile was shown before the native SDK finished picking up the signed-in session. ([#10899](https://github.com/clerk/javascript/pull/10899)) by [@wobsoriano](https://github.com/wobsoriano)

## 0.4.5

### Patch Changes

- Bump the bundled `clerk-ios` SDK from `1.7.1` to `1.7.2`. See the Clerk iOS release: https://github.com/clerk/clerk-ios/releases/tag/1.7.2. ([#10819](https://github.com/clerk/javascript/pull/10819)) by [@clerk-cookie](https://github.com/clerk-cookie)

## 0.4.4

### Patch Changes

- Published packages no longer include compiled test files, test type declarations, or test fixtures. ([#10522](https://github.com/clerk/javascript/pull/10522)) by [@dominic-clerk](https://github.com/dominic-clerk)

- Bump the bundled `clerk-android` SDK (`clerk-android-api` and `clerk-android-ui`) from `1.3.0` to `1.4.0`. See the Clerk Android release: https://github.com/clerk/clerk-android/releases/tag/v1.4.0. ([#10594](https://github.com/clerk/javascript/pull/10594)) by [@clerk-cookie](https://github.com/clerk-cookie)

- Bump the bundled `clerk-android` SDK (`clerk-android-api` and `clerk-android-ui`) from `1.4.0` to `1.4.1`. See the Clerk Android release: https://github.com/clerk/clerk-android/releases/tag/v1.4.1. ([#10611](https://github.com/clerk/javascript/pull/10611)) by [@clerk-cookie](https://github.com/clerk-cookie)

- Bump the bundled `clerk-ios` SDK from `1.6.2` to `1.7.0`. See the Clerk iOS release: https://github.com/clerk/clerk-ios/releases/tag/1.7.0. ([#10595](https://github.com/clerk/javascript/pull/10595)) by [@clerk-cookie](https://github.com/clerk-cookie)

- Bump the bundled `clerk-ios` SDK from `1.7.0` to `1.7.1`. See the Clerk iOS release: https://github.com/clerk/clerk-ios/releases/tag/1.7.1. ([#10606](https://github.com/clerk/javascript/pull/10606)) by [@clerk-cookie](https://github.com/clerk-cookie)

- Let `@clerk/expo` turn off the native iOS and Android SDKs' own update-required screens. `<ClerkProvider>` turns them off when it shows its own update screen, or when you set `updateRequiredViewEnabled={false}`, so an app whose version is older than its minimum sees one screen. Older versions of `@clerk/expo`, and apps without `expo-application`, which `@clerk/expo` needs to identify the app, keep the native screen. ([#10343](https://github.com/clerk/javascript/pull/10343)) by [@seanperez29](https://github.com/seanperez29)

## 0.4.3

### Patch Changes

- `tslib` is no longer installed as a runtime dependency. The published builds never imported it. ([#10521](https://github.com/clerk/javascript/pull/10521)) by [@dominic-clerk](https://github.com/dominic-clerk)

## 0.4.2

### Patch Changes

- Bump the bundled `clerk-ios` SDK from `1.6.1` to `1.6.2`. See the Clerk iOS release: https://github.com/clerk/clerk-ios/releases/tag/1.6.2. ([#10457](https://github.com/clerk/javascript/pull/10457)) by [@clerk-cookie](https://github.com/clerk-cookie)

## 0.4.1

### Patch Changes

- Bump the bundled `clerk-android` SDK (`clerk-android-api` and `clerk-android-ui`) from `1.2.1` to `1.3.0`. See the Clerk Android release: https://github.com/clerk/clerk-android/releases/tag/v1.3.0. by [@clerk-cookie](https://github.com/clerk-cookie)

## 0.4.0

### Minor Changes

- Remove the legacy client sync functions. Older `@clerk/expo` versions need them to configure the native components, which render blank without them. Update `@clerk/expo` to the latest version when you update this package. ([#9956](https://github.com/clerk/javascript/pull/9956)) by [@mikepitre](https://github.com/mikepitre)

## 0.3.0

### Minor Changes

- Add native module support for the upcoming single-token client sync between `@clerk/expo` and the Clerk iOS and Android SDKs. The native SDK's stored device token becomes the one token both runtimes use, and each side is notified to reload its own client when the other changes it. Existing sync behavior is unchanged until `@clerk/expo` adopts it. ([#9957](https://github.com/clerk/javascript/pull/9957)) by [@mikepitre](https://github.com/mikepitre)

## 0.2.0

### Minor Changes

- Add Expo SDK 58 support. ([#9791](https://github.com/clerk/javascript/pull/9791)) by [@wobsoriano](https://github.com/wobsoriano)

### Patch Changes

- Fix Android builds on Expo SDK 58. Compiling `@clerk/expo-native-components` no longer fails with `Unresolved reference 'LocalSavedStateRegistryOwner'`. ([#9791](https://github.com/clerk/javascript/pull/9791)) by [@wobsoriano](https://github.com/wobsoriano)

- Apply the Clerk theme to custom user-profile page backgrounds and navigation bars on iOS. ([#10272](https://github.com/clerk/javascript/pull/10272)) by [@juliusmarminge](https://github.com/juliusmarminge)

## 0.1.1

### Patch Changes

- Bump the bundled `clerk-android` SDK (`clerk-android-api` and `clerk-android-ui`) from `1.1.11` to `1.2.1`. See the Clerk Android release: https://github.com/clerk/clerk-android/releases/tag/v1.2.1. ([#10250](https://github.com/clerk/javascript/pull/10250)) by [@clerk-cookie](https://github.com/clerk-cookie)

- Native components now respect the `proxyUrl` passed to `<ClerkProvider>` and route Frontend API requests through the configured proxy. Applying the proxy requires a new app binary; a JS-only OTA update safely keeps the previous behavior. ([#9373](https://github.com/clerk/javascript/pull/9373)) by [@wobsoriano](https://github.com/wobsoriano)

## 0.1.0

### Minor Changes

- Introduce `@clerk/expo-native-components`, a new package that the native components (`AuthView`, `UserButton`, `UserProfileView`) now require. Install it and rebuild your app. ([#9955](https://github.com/clerk/javascript/pull/9955)) by [@mikepitre](https://github.com/mikepitre)

  ```sh
  npx expo install @clerk/expo-native-components
  ```

  If it's missing, rendering a native component throws an error with these same steps. Install the package before you ship this version in an over-the-air update, because the error is thrown at runtime and not at build time.

  Import the native components and their hooks from `@clerk/expo/native-components`. `@clerk/expo/native` is deprecated. It still works and logs a warning in development.

  Apps that don't install the package no longer include the Clerk iOS and Android SDKs and no longer require iOS 17. On Android, those apps also stop migrating biometric credentials enrolled with earlier versions of `@clerk/expo`, so users who weren't migrated by an earlier release need to enroll again.
