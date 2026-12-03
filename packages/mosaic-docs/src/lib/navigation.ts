import { pageGroups } from '@/lib/pages';
import type { NavGroup } from '@/ui/docs-nav';

export const navigation: NavGroup[] = pageGroups.map(group => ({
  title: group.title,
  items: group.pages.map(page => ({ title: page.title, href: page.href })),
}));
