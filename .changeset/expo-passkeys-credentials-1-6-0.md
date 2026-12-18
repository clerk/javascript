---
'@clerk/expo-passkeys': patch
---

Fix an Android `NoSuchMethodError` crash in `createPasskey()` when using `@clerk/expo-passkeys` alongside `@clerk/expo-native-components`. Update the Android `androidx.credentials` dependency to `1.6.0`.
