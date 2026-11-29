---
'@clerk/ui': patch
---

In apps that share one `react-dom` with Clerk UI, Clerk UI no longer delays the app's own Suspense content. Before, starting Clerk UI, mounting a component, opening a modal or drawer, prefetching the organization switcher, or showing the impersonation button could hold back the app's Suspense boundaries for up to 500 ms on React 18 and up to 300 ms on React 19. On React 19, Clerk components also appear as soon as their code loads, without an extra delay of up to 300 ms.

When the code for a Clerk component such as `<SignIn />`, or for a Clerk modal, fails to load, Clerk UI now retries a few times with a short delay, so a brief network drop no longer breaks it. If every attempt fails, Clerk UI logs an error, renders nothing for that component, and leaves the other Clerk components on the page in place. It tries again the next time the component renders, such as when its modal is opened again. A modal whose own component fails to load doesn't open, so the page stays usable.
