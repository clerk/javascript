# Mosaic docs

The documentation site for [`@clerk/mosaic`](../mosaic), Clerk's design system.

## Development

From the repository root:

```sh
pnpm dev:mosaic-docs
```

This builds `@clerk/mosaic` and starts the site at http://localhost:6021.

## Adding a guide

Add `src/content/<slug>.mdx`. It is served at `/docs/<slug>` and `/docs/<slug>.md`, and listed in the nav and `llms.txt`. Export its metadata at the top:

```mdx
export const metadata = {
  title: 'Setup',
  description: 'Install Mosaic and import its stylesheet.',
  order: 1,
};
```

`order` is optional. Guides with an order come first, then the rest by title.

A guide is listed under Get started unless it sets `group`, such as `group: 'Guides'`. Those groups come after Components and Primitives.

## Layout

The site is split into layers so the docs system can be reused. `src/layers.test.ts` enforces the import rules.

| Folder          | Contains                                                                                                                                                                      | May import    |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `src/core`      | Pure functions and the doc schema: page metadata, ordering and grouping, Markdown output, llms.txt, content negotiation, highlighting, the TOC and the remark headings plugin | packages only |
| `src/ui`        | React parts and `styles.css`                                                                                                                                                  | `src/core`    |
| `src/next`      | Next.js adapters, such as `markdownProxy`                                                                                                                                     | `src/core`    |
| everything else | Mosaic-specific content, data, examples and pages                                                                                                                             | anything      |

## Acknowledgements

The site's design and features were inspired by [Blume](https://github.com/haydenbleasel/blume) and [Fumadocs](https://github.com/fuma-nama/fumadocs).
