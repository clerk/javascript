import { groupPages } from '@/core/pages';
import { docHref, docKinds, docsOfKind } from '@/lib/docs';
import { type Guide, guideHref, guideMarkdown, guides } from '@/lib/guides';
import { docMarkdown } from '@/lib/llms-docs';

export interface Page {
  group: string;
  title: string;
  description: string;
  href: string;
  markdown: () => string;
}

export const pages: Page[] = [
  ...guides.filter(guide => guide.group === undefined).map(guide => guidePage(guide, 'Get started')),
  ...docKinds.flatMap(({ kind, title }) =>
    docsOfKind(kind).map(entry => ({
      group: title,
      title: entry.doc.name,
      description: entry.doc.description,
      href: docHref(entry),
      markdown: () => docMarkdown(entry),
    })),
  ),
  ...guides.flatMap(guide => (guide.group === undefined ? [] : [guidePage(guide, guide.group)])),
];

export const pageGroups = groupPages(pages);

function guidePage(guide: Guide, group: string): Page {
  return {
    group,
    title: guide.title,
    description: guide.description,
    href: guideHref(guide),
    markdown: () => guideMarkdown(guide),
  };
}
