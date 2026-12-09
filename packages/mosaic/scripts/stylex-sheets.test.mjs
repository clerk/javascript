import { describe, expect, it } from 'vitest';

import { withoutBaseRules } from './stylex-sheets.mjs';

const rule = key => [key, { ltr: `.${key}{color:red}` }, 3000];

describe('withoutBaseRules', () => {
  it('keeps an atom that two optional sheets share when styles.css lacks it', () => {
    const base = [rule('xbase')];
    const chart = withoutBaseRules(base, [rule('xbase'), rule('xshared'), rule('xchart')]);
    const table = withoutBaseRules(base, [rule('xbase'), rule('xshared'), rule('xtable')]);

    expect(chart.map(([key]) => key)).toEqual(['xshared', 'xchart']);
    expect(table.map(([key]) => key)).toEqual(['xshared', 'xtable']);
  });
});
