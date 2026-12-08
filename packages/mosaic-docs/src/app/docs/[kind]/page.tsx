import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { findGuide, guideHref, guides } from '@/lib/guides';
import { DocsPage } from '@/ui/docs-page';

export const dynamicParams = false;

export function generateStaticParams(): { kind: string }[] {
  return guides.map(({ slug }) => ({ kind: slug }));
}

export async function generateMetadata({ params }: PageProps<'/docs/[kind]'>): Promise<Metadata> {
  const guide = findGuide((await params).kind);
  return guide
    ? {
        title: guide.title,
        description: guide.description,
        alternates: { types: { 'text/markdown': `${guideHref(guide)}.md` } },
      }
    : {};
}

export default async function GuidePage({ params }: PageProps<'/docs/[kind]'>) {
  const guide = findGuide((await params).kind);
  if (!guide) {
    notFound();
  }

  return (
    <DocsPage
      headings={guide.headings}
      markdownHref={`${guideHref(guide)}.md`}
    >
      <guide.Content />
    </DocsPage>
  );
}
