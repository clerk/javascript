declare module '*.mdx' {
  import type { MDXContent } from 'mdx/types';

  import type { TocHeading } from '@/core/toc';

  export const metadata: unknown;
  export const headings: TocHeading[];
  const Content: MDXContent;
  export default Content;
}
