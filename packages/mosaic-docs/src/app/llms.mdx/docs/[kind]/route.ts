import { notFound } from 'next/navigation';

import { findGuide, guideMarkdown, guides } from '@/lib/guides';

export const dynamicParams = false;

export function generateStaticParams(): { kind: string }[] {
  return guides.map(({ slug }) => ({ kind: slug }));
}

export async function GET(_request: Request, { params }: RouteContext<'/llms.mdx/docs/[kind]'>) {
  const guide = findGuide((await params).kind);
  if (!guide) {
    notFound();
  }

  return new Response(guideMarkdown(guide), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
}
