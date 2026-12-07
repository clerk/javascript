---
'@clerk/expo-biometrics': patch
---

Fix iOS builds that use Expo's Swift Package Manager support (`experiments.swiftPackageManager`), which stopped during setup because the module's linked frameworks were only declared in its podspec.
