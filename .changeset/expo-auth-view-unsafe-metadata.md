---
'@clerk/expo-native-components': minor
---

`AuthView` accepts `unsafeMetadata`. When the flow creates a sign-up, including a sign-in that turns into a sign-up, the metadata is stored on the new user, so it is already in the `user.created` webhook. Sign-ins to an existing account don't send it.

```tsx
<AuthView unsafeMetadata={{ signUpPlatform: 'ios', termsAcceptedVersion: '2026-11-18' }} />
```
