export const baseSheet = { fileName: 'styles.css', entry: 'src/styles/index.ts' };

export const optionalSheets = [
  { fileName: 'chart.css', entry: 'src/styles/chart.ts', components: 'components/chart/' },
];

export function withoutBaseRules(baseRules, rules) {
  const baseKeys = new Set(baseRules.map(([key]) => key));
  return rules.filter(([key]) => !baseKeys.has(key));
}
