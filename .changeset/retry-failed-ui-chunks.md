---
'@clerk/ui': patch
---

When the code for a Clerk component such as `<SignIn />`, or for a Clerk modal or drawer, fails to load, Clerk UI now retries a few times with a short delay. If every attempt fails, Clerk UI logs an error, renders nothing for that component, and leaves the other Clerk components on the page in place. Before, one failed load removed every Clerk component on the page until a reload. A component on the page tries again the next time it renders. A modal or drawer whose own component fails to load closes as if the user had dismissed it, so the page stays usable, and opening it again retries the load.
