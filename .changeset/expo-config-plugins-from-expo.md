---
'@clerk/expo': patch
'@clerk/expo-google-signin': patch
'@clerk/expo-native-components': patch
---

The config plugins now load `expo/config-plugins` from your app's `expo` package instead of `@expo/config-plugins`, which they didn't declare. Prebuild no longer fails with `Cannot find module '@expo/config-plugins'` when your package manager doesn't hoist dependencies, such as pnpm with `hoist=false`.
