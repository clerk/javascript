---
'@clerk/react-router': patch
---

Apply `VITE_CLERK_TELEMETRY_DISABLED` and `VITE_CLERK_TELEMETRY_DEBUG` to the Backend API client returned by `clerkClient()`, including when they come from the loader context.
