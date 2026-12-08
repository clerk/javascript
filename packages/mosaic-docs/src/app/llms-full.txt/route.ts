import { llmsFull } from '@/core/llms';
import { pages } from '@/lib/pages';
import { site } from '@/lib/site';

export const dynamic = 'force-static';

export function GET() {
  const markdown = llmsFull(
    site,
    pages.map(page => ({ href: page.href, markdown: page.markdown() })),
  );
  return new Response(markdown, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
