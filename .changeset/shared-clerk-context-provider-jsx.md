---
'@clerk/shared': patch
---

Fix a "Cannot find namespace 'JSX'" type error from `ClerkContextProvider` for projects using React 19 types with `skipLibCheck: false`.
