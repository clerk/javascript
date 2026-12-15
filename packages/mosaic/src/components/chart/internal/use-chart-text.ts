import React from 'react';

import { useMessages } from '../../../localization/context';
import type { ChartMessages } from '../../../primitives/chart';
import type { ChartFormat } from './use-chart-format';

type ChartText = Readonly<{
  formatCategory: (key: string) => string;
  formatValue: (value: number) => string;
  messages: ChartMessages;
}>;

/** What every chart type reads out: localized key hints, and periods and values in their tooltip form. */
export function useChartText(format: ChartFormat): ChartText {
  const text = useMessages('chart');
  const formatCategory = React.useCallback((key: string) => format.category(key, 'tooltip'), [format]);
  const formatValue = React.useCallback((value: number) => format.value(value, 'tooltip'), [format]);
  return {
    formatCategory,
    formatValue,
    messages: {
      navigate: text.keyboardNavigate,
      activate: text.keyboardActivate,
      dismiss: text.keyboardDismiss,
      noValues: text.noValues,
    },
  };
}
