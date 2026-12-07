---
'@clerk/expo-native-components': patch
---

Fix a light or dark mode change closing the iOS `UserButton`'s open profile when the app's `ClerkTheme` sets `darkColors` but no `colors` or `design`.
