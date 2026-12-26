---
'@clerk/expo-native-components': patch
---

Keep the Android packaging exclusion inside the Android configuration when other Gradle blocks follow it. If the plugin needs to add a packaging block but cannot locate the Android block, prebuild reports an error.
