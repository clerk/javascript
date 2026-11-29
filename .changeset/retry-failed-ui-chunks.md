---
'@clerk/ui': patch
---

When the code for a Clerk component such as `<SignIn />`, or for a Clerk modal, fails to load, Clerk UI now retries a few times with a short delay, so a brief network drop no longer breaks it. If every attempt fails, Clerk UI logs an error, renders nothing for that component, and leaves the other Clerk components on the page in place. Before, one failed load removed every Clerk component on the page until a reload. Clerk UI now tries again the next time the component renders, such as when its modal is opened again. A modal whose own component fails to load doesn't open, so the page stays usable.
