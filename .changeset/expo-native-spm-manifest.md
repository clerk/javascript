---
'@clerk/expo-native-components': patch
---

Fix iOS builds that use Expo's Swift Package Manager integration (`experiments.swiftPackageManager`). The package now ships a `Package.swift` that declares its `clerk-ios` dependency (`ClerkKit` and `ClerkKitUI`) and the iOS 17 minimum, so the generated `ClerkExpo` target no longer fails with `Unable to resolve module dependency: 'ClerkKit'`.
