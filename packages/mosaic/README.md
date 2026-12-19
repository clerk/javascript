<p align="center">
  <a href="https://clerk.com?utm_source=github&utm_medium=clerk_mosaic" target="_blank" rel="noopener noreferrer">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://images.clerk.com/static/logo-dark-mode-400x400.png">
      <img src="https://images.clerk.com/static/logo-light-mode-400x400.png" height="64">
    </picture>
  </a>
  <br />
  <h1 align="center">@clerk/mosaic</h1>
</p>

<div align="center">

[![Clerk documentation](https://img.shields.io/badge/documentation-clerk-green.svg)](https://clerk.com/docs?utm_source=github&utm_medium=clerk_mosaic)
[![Follow on X](https://img.shields.io/twitter/follow/clerk?style=social)](https://x.com/intent/follow?screen_name=clerk)

[Changelog](https://github.com/clerk/javascript/blob/main/packages/mosaic/CHANGELOG.md)
·
[Report a Bug](https://github.com/clerk/javascript/issues/new?assignees=&labels=needs-triage&projects=&template=BUG_REPORT.yml)
·
[Request a Feature](https://feedback.clerk.com/roadmap)
·
[Get help](https://clerk.com/contact/support?utm_source=github&utm_medium=clerk_mosaic)

</div>

## Getting started

`@clerk/mosaic` provides Clerk's experimental next-generation React components.

This package lets you preview and provide feedback on Clerk's next generation of components.

When stable, components will move to be exported through the regular packages.

> :construction: We reserve the right to make breaking changes in minors, please pin your version.

### Prerequisites

- Node.js `>=20.9.0` or later
- A supported React-based Clerk SDK that renders a `ClerkProvider`
  - `@clerk/react` version 6 or later
  - `@clerk/nextjs` version 7 or later
  - Other React-based Clerk SDKs may also work, but are currently untested
- React 18 or 19
- A bundler that supports ESM, because `@clerk/mosaic` is ESM-only
  - With the Next.js Pages Router and webpack, set `bundlePagesRouterDependencies: true` or add `@clerk/nextjs` to `transpilePackages` in `next.config.js`

### Installation

```shell

npm install --save-exact @clerk/mosaic
pnpm add --save-exact @clerk/mosaic
yarn add --exact @clerk/mosaic
```

## Usage

Import the stylesheet and render the components from `@clerk/nextjs/preview` beneath `ClerkProvider`:

```tsx
import { ClerkProvider } from '@clerk/nextjs';
import { Switcher } from '@clerk/nextjs/preview';
import '@clerk/nextjs/preview/styles.css';

export function App({ children }) {
  return (
    <ClerkProvider publishableKey={process.env.CLERK_PUBLISHABLE_KEY}>
      <Switcher />
      {children}
    </ClerkProvider>
  );
}
```

If you want to use custom CSS to theme the components, instead import the stylesheet into a cascade layer:

```css
@import '@clerk/nextjs/preview/styles.css' layer(components);
```

This ensures your unlayered custom CSS takes priority. Expect more documentation on custom theming soon.

If you render `BarChart` or `LineChart` from `@clerk/mosaic/components/chart`, also import `@clerk/mosaic/chart.css` after `styles.css`, into the same layer. `styles.css` does not include the chart's styles.

### Set a color scheme

Mosaic's colors use [`light-dark()`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/light-dark), which resolves against the `color-scheme` in scope. Mosaic does not set one, so your app must:

```css
:root {
  color-scheme: light dark;
}
```

Use `light dark` to follow the visitor's system setting, or `light` or `dark` to pin one. You can also set it on any element to scope a scheme to part of the page.

## Troubleshooting

### A Clerk hook says it can only be used within `<ClerkProvider />`

Mosaic and your Clerk framework SDK must resolve the same copy of `@clerk/shared`. If `<ClerkProvider />` is present but you still see this error, deduplicate your dependencies:

```shell
npm dedupe
pnpm dedupe
yarn dedupe @clerk/shared
```

Check the installed versions:

```shell
npm ls @clerk/shared
pnpm why @clerk/shared
yarn why @clerk/shared
```

If multiple versions remain, the supported ranges are likely incompatible. Update Mosaic and your Clerk framework SDK to the latest versions, then deduplicate again.

### Components render with transparent backgrounds or missing colors

Your app does not set a `color-scheme`; see [Set a color scheme](#set-a-color-scheme). This is most visible when your build runs the stylesheet through Lightning CSS, as Tailwind CSS v4 does. For browser targets without native `light-dark()` support, Lightning CSS rewrites `light-dark()` into a fallback that only works once a `color-scheme` is declared, so without one each color resolves to two values at once (for example `#171717 #fafafa`), which is invalid and drops the property.

## License

This project is licensed under the **MIT license**.

See [LICENSE](https://github.com/clerk/javascript/blob/main/packages/mosaic/LICENSE) for more information.
