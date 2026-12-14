---
'@clerk/expo-passkeys': patch
---

Bump the bundled Android `androidx.credentials` dependency from `1.3.0-rc01` to `1.6.0` to match clerk-android, fixing a `NoSuchMethodError` crash in `createPasskey()` on Android when `@clerk/expo-passkeys` is used together with `@clerk/expo-native-components`.
