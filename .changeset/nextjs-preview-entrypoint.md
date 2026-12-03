---
'@clerk/nextjs': minor
---

Add the `@clerk/nextjs/preview` entry point for trying out Clerk's next-generation components. If you try them out, make sure to pin your version as these components can have breaking changes in any release, including patch releases.

These components are ESM-only. If you use the Pages Router with webpack, set `bundlePagesRouterDependencies: true` or add `@clerk/nextjs` to `transpilePackages` in your `next.config.js`.
