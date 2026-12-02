---
'@clerk/expo-native-components': minor
---

`AuthView` accepts `preferredEmailStrategy`. On an instance that offers both the email link and the email code, a sign-in that starts on an email strategy defaults to the email link. Pass `preferredEmailStrategy="email_code"` to start on the code instead:

```tsx
<AuthView preferredEmailStrategy='email_code' />
```

It applies only when the sign-in would start on one of the two email strategies and the other is available for the same email address, so a passkey or password still comes first where it does today.
