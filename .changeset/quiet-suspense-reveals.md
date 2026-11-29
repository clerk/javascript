---
'@clerk/ui': patch
---

In apps that share one `react-dom` with Clerk UI, starting Clerk UI, mounting a component, opening a modal or drawer, prefetching the organization switcher, and showing the impersonation button no longer hold back the app's own Suspense boundaries. Before, each of these could delay them by up to 500 ms on React 18 and up to 300 ms on React 19. On React 19, Clerk components also appear as soon as their code loads, without an extra delay of up to 300 ms.
