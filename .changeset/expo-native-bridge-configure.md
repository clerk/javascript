---
'@clerk/expo': minor
'@clerk/expo-native-components': minor
---

`@clerk/expo` now requires `@clerk/expo-native-components` 0.5.0 or later, because the native method that configures the Clerk SDK changed. Upgrade both packages together, then rebuild your app. If the app runs a native build from an older `@clerk/expo-native-components`, native components are disabled and an error explains the mismatch.
