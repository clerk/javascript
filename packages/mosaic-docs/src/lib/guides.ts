import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { MDXContent } from 'mdx/types';

import { mdxToMarkdown } from '@/core/mdx-markdown';
import { orderPages, type PageMetadata, parseMetadata } from '@/core/pages';
import type { TocHeading } from '@/core/toc';
import { guideModules } from '@/generated/guides';

export interface Guide extends PageMetadata {
  slug: string;
  headings: TocHeading[];
  Content: MDXContent;
}

export const guides: Guide[] = orderPages(
  guideModules.map(({ slug, content }) => ({
    slug,
    ...parseMetadata(`src/content/${slug}.mdx`, content.metadata),
    headings: content.headings,
    Content: content.default,
  })),
);

export function findGuide(slug: string): Guide | undefined {
  return guides.find(entry => entry.slug === slug);
}

export function guideHref(entry: Pick<Guide, 'slug'>): string {
  return `/docs/${entry.slug}`;
}

export function guideMarkdown(entry: Pick<Guide, 'slug'>): string {
  return mdxToMarkdown(readFileSync(path.join(process.cwd(), `src/content/${entry.slug}.mdx`), 'utf8'));
}
