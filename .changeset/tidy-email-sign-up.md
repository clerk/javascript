---
"@clerk/expo-native-components": patch
---

`AuthView` uses `preferredEmailStrategy` for new sign-up email verifications when the instance enables that strategy for email verification. A verification already in progress keeps its current method.
