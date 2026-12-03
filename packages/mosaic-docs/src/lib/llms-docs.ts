import { docToMarkdown } from '@/core/doc-markdown';
import { type DocEntry, relatedMarkdownHref } from '@/lib/docs';

export function docMarkdown(entry: DocEntry): string {
  return docToMarkdown(entry.doc, relatedMarkdownHref);
}
