export function mdxToMarkdown(source: string): string {
  let fenced = false;
  let esm = false;
  const lines: string[] = [];
  let dropBlank = false;
  for (const line of source.split('\n')) {
    if (line.startsWith('```')) {
      fenced = !fenced;
    }
    if (!fenced && line.startsWith('export ')) {
      esm = true;
    }
    if (esm) {
      esm = line !== '';
      continue;
    }
    if (!fenced && /^<\/?Steps>$/.test(line)) {
      dropBlank = true;
      continue;
    }
    if (dropBlank && line === '') {
      dropBlank = false;
      continue;
    }
    dropBlank = false;
    lines.push(line);
  }
  return lines.join('\n');
}
