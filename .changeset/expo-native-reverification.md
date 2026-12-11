---
'@clerk/expo': minor
'@clerk/expo-native-components': minor
---

`useReverification()` now works on iOS and Android. When a request needs the user to verify their identity again, the app shows the native Clerk SDK's reverification sheet and retries the request once the user verifies. Closing the sheet rejects with the same `reverification_cancelled` error as on the web. When the user resets their password in the sheet, `useReverification(fetcher, { passReverificationResult: true })` passes the retry a `passwordReset` result, as on the web. Rebuild your app's native code after upgrading `@clerk/expo-native-components` to get the sheet; until then, `useReverification()` behaves as before.
