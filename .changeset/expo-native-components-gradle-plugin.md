---
'@clerk/expo-native-components': patch
---

The Android module now builds with Expo's `expo-module-gradle-plugin` in place of the legacy `ExpoModulesCorePlugin.gradle` script, the same setup the Expo module template uses. On Expo SDK 56 and later this lets the module use type descriptors generated at compile time, so it no longer needs Kotlin reflection for them at app launch.
