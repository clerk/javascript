---
'@clerk/astro': patch
---

Fix TypeScript errors in `@clerk/astro/components` when type-checking Astro projects with TypeScript 7.1 and `@astrojs/ts-content-mapper`, and mount `<OAuthConsent />` on the client:

- Remove the dependency on dev-only `@clerk/ui/internal` types from published `.astro` components so strict package managers (such as pnpm) no longer fail with `TS2307` when importing `@clerk/astro/components`.
- Include `'oauth-consent'` in `InternalUIComponentId` and mount `<OAuthConsent />` via `mountOAuthConsent`.
- Narrow `Astro.props` on `mode === 'modal'` before reading `unsafeMetadata` in `<SignUpButton />`.
