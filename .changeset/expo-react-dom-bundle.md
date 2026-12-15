---
'@clerk/react': patch
---

Stop React Native apps from bundling `react-dom` and `react-dom/client` through `@clerk/react`. The package now resolves to a native entry under the `react-native` export condition, so `@clerk/expo` apps no longer evaluate the shared-module registration that only the web UI needs. Web entries are unchanged and still register the host React for `@clerk/ui`.
