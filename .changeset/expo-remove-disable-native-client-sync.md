---
'@clerk/expo': minor
---

Remove the `__experimental_disableNativeClientSync` prop from `ClerkProvider`. Native client sync only runs when `@clerk/expo-native-components` is installed, so apps without native components don't need the prop. Remove it from your `ClerkProvider` if you pass it.
