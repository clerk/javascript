---
'@clerk/expo-native-components': patch
---

Fix a dismissible `UserProfileView` on iOS staying open as an empty screen when the user signs out. It now closes and calls `onDismiss`, as it does on Android.
