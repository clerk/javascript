---
'@clerk/ui': patch
---

In apps that share one `react-dom` with Clerk UI, Clerk UI no longer delays the app's own Suspense content. Before, starting Clerk UI, mounting a component, opening a modal or drawer, prefetching the organization switcher, or showing the impersonation button could hold back the app's Suspense boundaries for up to 500 ms on React 18 and up to 300 ms on React 19. On React 19, Clerk components also appear as soon as their code loads, without an extra delay of up to 300 ms.

A component whose code fails to load now logs an error and renders nothing, instead of removing every Clerk component on the page. Clerk UI tries to load it again the next time the component is shown, such as when its modal is opened again.
