---
"@clerk/expo-native-components": minor
---

Add a `persistIdentifiers` prop to `AuthView`. It defaults to `true`, which keeps the current behavior of remembering the sign-in identifier between launches. Set it to `false` on shared devices to stop prefilling the previous user's email address or phone number; identifiers stored by earlier launches are cleared and new ones are kept in memory only.
