---
'@clerk/react': patch
---

Avoid eagerly loading the `@clerk/ui` bundle on initial `<ClerkProvider>` mount when no UI components or modals are rendered.
