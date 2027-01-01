---
'@clerk/expo-native-components': minor
---

Add a `layout` prop to `UserProfileView`. On iOS, the default `'automatic'` shows the list of rows beside the selected page when the profile has room, such as full screen on iPad or on an open iPhone Duo, and keeps the open pages when it switches between that and a single stack; pass `layout="stack"` to always use a single stack, for example inside a column of your own split view.
