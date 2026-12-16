---
'@clerk/expo': minor
---

With `@clerk/expo-native-components` installed and a version of `@clerk/clerk-js` that supports it, every Frontend API request carries a DPoP proof from the native SDK's device key, so the client is bound to the device and a token copied off it is rejected once the instance enforces device binding. A token the server rejects because it is bound to another key, or because it was sent without a proof, is dropped, and the next request creates a new client. This holds in an app that no longer signs its requests, such as a later build without native components, so a token bound by an earlier build does not stop Clerk from loading. Apps without native components, including Expo Go, stay unbound and keep working.
