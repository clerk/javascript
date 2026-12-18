import { llmsIndex } from '@/core/llms';
import { pageGroups } from '@/lib/pages';
import { site } from '@/lib/site';

export const dynamic = 'force-static';

export function GET() {
  return new Response(llmsIndex(site, pageGroups), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
