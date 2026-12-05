---
'@clerk/expo-native-components': patch
---

Fix iOS builds that use Expo's Swift Package Manager support (`experiments.swiftPackageManager`), which failed with `Unable to resolve module dependency: 'ClerkKit'`.
