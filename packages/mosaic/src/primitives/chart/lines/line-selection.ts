import { nearestCategory, type SelectionModel } from '../internal/selection';
import type { ChartActive, ChartCategory, ChartSelection } from '../types';
import type { LineLayout, PreparedLines } from './line-layout';

type LineSelectionOptions<TDatum> = Readonly<{
  prepared: PreparedLines;
  layout: Pick<LineLayout, 'plot' | 'categories'>;
  data: readonly TDatum[];
  formatValue: (value: number) => string;
}>;

/** Selects a category where at least one series has a value. */
export function lineSelectionModel<TDatum>({
  prepared,
  layout,
  data,
  formatValue,
}: LineSelectionOptions<TDatum>): SelectionModel<ChartSelection, ChartActive<TDatum>> {
  const { categories, plot } = layout;
  const select = ({ key, datumIndex }: ChartCategory) =>
    prepared.lines.some(line => line.values[datumIndex] !== null) ? { category: key } : null;

  return {
    hitTest: ({ x }) => {
      const category = categories[nearestCategory(categories, x)];
      return category ? { category: category.key, selection: select(category) } : null;
    },
    land: select,
    resolve: (_, category) => {
      const datum = data[category.datumIndex];
      const selection = select(category);
      return selection && datum !== undefined ? { ...selection, datumIndex: category.datumIndex, datum } : null;
    },
    describe: ({ datumIndex }) =>
      prepared.lines
        .flatMap(({ label, values }) => {
          const value = values[datumIndex] ?? null;
          return value === null ? [] : [`${label} ${formatValue(value)}`];
        })
        .join(', '),
    verticalInstructions: '',
    anchor: (_, { center }) => ({ left: center, right: center, y: plot.y }),
    surfaceAttributes: () => ({}),
  };
}
