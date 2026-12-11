export interface PageMetadata {
  title: string;
  description: string;
  order?: number;
  group?: string;
}

export interface PageGroup<T> {
  title: string;
  pages: T[];
}

export function parseMetadata(name: string, value: unknown): PageMetadata {
  if (typeof value !== 'object' || value === null) {
    throw new TypeError(`${name}: export metadata with a title and a description`);
  }
  const title = 'title' in value ? value.title : undefined;
  const description = 'description' in value ? value.description : undefined;
  const order = 'order' in value ? value.order : undefined;
  const group = 'group' in value ? value.group : undefined;
  if (typeof title !== 'string') {
    throw new TypeError(`${name}: metadata.title must be a string`);
  }
  if (typeof description !== 'string') {
    throw new TypeError(`${name}: metadata.description must be a string`);
  }
  if (order !== undefined && typeof order !== 'number') {
    throw new TypeError(`${name}: metadata.order must be a number`);
  }
  if (group !== undefined && typeof group !== 'string') {
    throw new TypeError(`${name}: metadata.group must be a string`);
  }
  return {
    title,
    description,
    ...(order === undefined ? {} : { order }),
    ...(group === undefined ? {} : { group }),
  };
}

export function orderPages<T extends { title: string; order?: number }>(pages: T[]): T[] {
  return pages.toSorted(
    (a, b) =>
      (a.order ?? Number.POSITIVE_INFINITY) - (b.order ?? Number.POSITIVE_INFINITY) || a.title.localeCompare(b.title),
  );
}

export function groupPages<T extends { group: string; href: string }>(pages: T[]): PageGroup<T>[] {
  const hrefs = new Set<string>();
  const groups = new Map<string, T[]>();
  for (const page of pages) {
    if (hrefs.has(page.href)) {
      throw new Error(`Two pages share ${page.href}`);
    }
    hrefs.add(page.href);
    groups.set(page.group, [...(groups.get(page.group) ?? []), page]);
  }
  return [...groups].map(([title, grouped]) => ({ title, pages: grouped }));
}
