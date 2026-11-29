---
'@clerk/ui': patch
---

Clerk UI no longer delays the host app's Suspense content. When Clerk UI started, mounted a component, opened a modal or drawer, prefetched the organization switcher, or showed the impersonation button, it committed an empty Suspense fallback. In apps that share one `react-dom` with Clerk UI, React then held back the app's own Suspense boundaries for up to 500 ms on React 18 and 300 ms on React 19. On React 19, Clerk components also appear as soon as their code loads, without an extra delay of about 300 ms.

A component whose code fails to load now logs an error and renders nothing, instead of removing every Clerk component on the page. Clerk UI tries to load it again the next time the component is shown, such as when its modal is opened again.
