export function splitTags(text: string, delimiters: string[]): string[] {
  let parts = [text];
  for (const delimiter of [...delimiters, '\n', '\r', '\t']) {
    parts = parts.flatMap(part => part.split(delimiter));
  }
  return parts;
}
