---
'@clerk/react-router': patch
---

Fix `<ClerkProvider>` throwing a missing loader data error on pre-rendered pages of apps that set `ssr: false`.
