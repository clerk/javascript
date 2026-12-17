---
'@clerk/react': patch
---

Stop bundling `react-dom` in React Native apps that use `@clerk/expo`. This makes the native bundle smaller, and iOS and Android builds no longer fail when `react-dom` isn't installed. Web builds are unchanged.
