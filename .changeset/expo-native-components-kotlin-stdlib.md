---
'@clerk/expo-native-components': patch
---

Stop removing the Clerk Android SDK's Kotlin standard library dependency. Android builds now use the Kotlin standard library version the Clerk Android SDK was compiled with, or a newer one, instead of the older version bundled with Expo and React Native. This prevents a `NoClassDefFoundError` crash at startup once the package moves to a Clerk Android SDK built with a newer Kotlin version.
