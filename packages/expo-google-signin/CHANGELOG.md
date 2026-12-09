# @clerk/expo-google-signin

## 1.1.2

### Patch Changes

- Fix iOS builds that use Expo's Swift Package Manager support (`experiments.swiftPackageManager`), which failed with `Unable to resolve module dependency: 'GoogleSignIn'`. ([#11140](https://github.com/clerk/javascript/pull/11140)) by [@wobsoriano](https://github.com/wobsoriano)

## 1.1.1

### Patch Changes

- The config plugins now load `expo/config-plugins` from your app's `expo` package instead of `@expo/config-plugins`, which they didn't declare. Prebuild no longer fails with `Cannot find module '@expo/config-plugins'` when your package manager doesn't hoist dependencies, such as pnpm with `hoist=false`. ([#11052](https://github.com/clerk/javascript/pull/11052)) by [@wobsoriano](https://github.com/wobsoriano)

## 1.1.0

### Minor Changes

- Add Expo SDK 58 support. ([#9791](https://github.com/clerk/javascript/pull/9791)) by [@wobsoriano](https://github.com/wobsoriano)

## 1.0.4

### Patch Changes

- Fix Android builds failing on Android Gradle Plugin 9 with `Cannot add extension with name 'kotlin'`. ([#9662](https://github.com/clerk/javascript/pull/9662)) by [@wobsoriano](https://github.com/wobsoriano)

## 1.0.3

### Patch Changes

- Android now reports the Google account's stable identifier (the ID token's `sub` claim) as `user.id` instead of the email address, matching iOS. ([#9606](https://github.com/clerk/javascript/pull/9606)) by [@wobsoriano](https://github.com/wobsoriano)

## 1.0.2

### Patch Changes

- Fix iOS Google sign-in failing with `GOOGLE_SIGN_IN_ERROR` in apps with more than one window or scene. The presenting view controller is now resolved from the key window of the foreground-active scene instead of an arbitrary window, so overlays such as splash screens or windows created by other modules no longer break the sign-in flow. ([#9505](https://github.com/clerk/javascript/pull/9505)) by [@wobsoriano](https://github.com/wobsoriano)

## 1.0.1

### Patch Changes

- Pass the underlying Android Credential Manager message through when a sign-in is cancelled, so `@clerk/expo` can tell a provider failure apart from a dismissed account chooser. Upgrade `@clerk/expo` alongside this and rebuild your native app to get the fix. ([#9464](https://github.com/clerk/javascript/pull/9464)) by [@wobsoriano](https://github.com/wobsoriano)

## 1.0.0

### Major Changes

- The native Google Sign-In module has moved out of `@clerk/expo` into a new optional package, `@clerk/expo-google-signin`. Apps that don't use `useSignInWithGoogle` no longer pull in the native Google Sign-In dependencies during prebuild. ([#9015](https://github.com/clerk/javascript/pull/9015)) by [@wobsoriano](https://github.com/wobsoriano)

  If you use native Google Sign-In, install the new package:

  ```sh
  npx expo install @clerk/expo-google-signin
  ```

  add its config plugin alongside `@clerk/expo` in your app config:

  ```json
  {
    "expo": {
      "plugins": ["@clerk/expo", "@clerk/expo-google-signin"]
    }
  }
  ```

  then rebuild your native app. The `useSignInWithGoogle` hook is still exported from `@clerk/expo/google` and its API is unchanged; it now requires `@clerk/expo-google-signin` to provide the native module, and throws an actionable error if it is missing.
