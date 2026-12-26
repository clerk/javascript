---
'@clerk/expo-native-components': patch
---

Expo prebuild now stops if it can't read `ios/Podfile.properties.json` as a JSON object, preserving your existing settings. If the file is missing, the plugin still creates it with the minimum iOS deployment target.
