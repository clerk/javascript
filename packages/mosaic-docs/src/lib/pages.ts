import { groupPages } from '@/core/pages';
import { docHref, docKinds, docsOfKind } from '@/lib/docs';
import { guideHref, guideMarkdown, guides } from '@/lib/guides';
import { docMarkdown } from '@/lib/llms-docs';

export interface Page {
  group: string;
  title: string;
  description: string;
  href: string;
  markdown: () => string;
}

export const pages: Page[] = [
  ...guides.map(guide => ({
    group: 'Get started',
    title: guide.title,
    description: guide.description,
    href: guideHref(guide),
    markdown: () => guideMarkdown(guide),
  })),
  ...docKinds.flatMap(({ kind, title }) =>
    docsOfKind(kind).map(entry => ({
      group: title,
      title: entry.doc.name,
      description: entry.doc.description,
      href: docHref(entry),
      markdown: () => docMarkdown(entry),
    })),
  ),
];

export const pageGroups = groupPages(pages);
