---
'@clerk/expo-native-components': patch
---

Stop removing the Clerk Android SDK's Kotlin standard library dependency. Gradle can now resolve the Kotlin standard library version the Clerk Android SDK requires, instead of the older version bundled with Expo and React Native. This prevents a `NoClassDefFoundError` crash at startup once the package moves to a Clerk Android SDK built with a newer Kotlin version. If your app forces an older `kotlin-stdlib` version, remove that override so the Clerk Android SDK gets the version it requires.
