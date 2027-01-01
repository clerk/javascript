---
'@clerk/expo-native-components': patch
---

Fix Android builds on Expo SDK 59. New SDK 59 apps set `expo.useOkHttp5=true`, which adds OkHttp 5.5.1, and the build no longer fails with `Cannot find a version of 'com.squareup.okhttp3:okhttp' that satisfies the version constraints`. `@clerk/expo-native-components` now asks for OkHttp 5.4.0 or newer instead of exactly 5.4.0.
