'use client';

import { Button } from '@clerk/mosaic/components/button';
import {
  BarChart,
  type BarChartHighlight,
  type BarChartProjection,
  type BarSelection,
  Chart,
  type ChartSeries,
} from '@clerk/mosaic/components/chart';
import { type ReactNode, useRef, useState } from 'react';

import type { StoryMeta } from '@/lib/types';

import { formatDay, formatMonth, formatWeek } from './fixtures/chart-dates';

export { default as __source } from './chart.component.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  status: 'wip',
  title: 'Chart',
  label: 'Chart',
  source: 'packages/mosaic/src/components/chart/index.ts',
};

const dailyAgents = [
  23, 25, 24, 22, 9, 8, 26, 30, 32, 29, 27, 11, 10, 36, 39, 40, 38, 35, 15, 13, 43, 46, 48, 45, 42, 17, 16, 50, 53, 23,
].map((agents, i) => ({ day: new Date(Date.UTC(2026, 9, 27 + i)).toISOString().slice(0, 10), agents }));

type DayRow = (typeof dailyAgents)[number];

const agentsByDay: ChartSeries<DayRow>[] = [
  { key: 'agents', label: 'Active agents', color: 1, value: row => row.agents },
];

const getDay = (row: DayRow) => row.day;

const monthlyAgents = [
  { month: '2026-09-01', agents: 41 },
  { month: '2026-10-01', agents: 213 },
  { month: '2026-11-01', agents: 356 },
];

type MonthRow = (typeof monthlyAgents)[number];

const agentsByMonth: ChartSeries<MonthRow>[] = [
  { key: 'agents', label: 'Active agents', color: 1, value: row => row.agents },
];

const getMonth = (row: MonthRow) => row.month;

export function Default() {
  return (
    <BarChart.Root
      aria-label='Active agents by day'
      data={dailyAgents}
      index={getDay}
      series={agentsByDay}
      formatCategory={formatDay}
    />
  );
}

export function Zoom() {
  const zoom = Chart.useZoom();
  return (
    <>
      <BarChart.Root
        aria-label='Active agents by day'
        zoom={zoom}
        data={dailyAgents}
        index={getDay}
        series={agentsByDay}
        formatCategory={formatDay}
      />
      <div style={{ display: 'flex', gap: 8 }}>
        <Button
          size='sm'
          variant='outline'
          onClick={() => zoom.setRange({ start: '2026-11-19', end: '2026-11-25' })}
        >
          Last 7 days
        </Button>
        {zoom.canGoBack ? (
          <Button
            size='sm'
            variant='ghost'
            onClick={zoom.back}
          >
            Back
          </Button>
        ) : null}
        <Button
          size='sm'
          variant='ghost'
          disabled={zoom.range === null}
          onClick={zoom.reset}
        >
          Reset zoom
        </Button>
      </div>
    </>
  );
}

export function FewBars() {
  return (
    <BarChart.Root
      aria-label='Active agents by month'
      data={monthlyAgents}
      index={getMonth}
      series={agentsByMonth}
      formatCategory={formatMonth}
    />
  );
}

export function Projection() {
  return (
    <BarChart.Root
      aria-label='Active agents by month'
      data={monthlyAgents}
      index={getMonth}
      series={agentsByMonth}
      formatCategory={formatMonth}
      projection={{
        category: '2026-11-01',
        value: 410,
        label: 'Projected',
        description: 'Projected active agents for the month in progress',
      }}
    />
  );
}

const growth = [
  {
    week: '2026-01-05',
    retained: 120,
    reactivated: 18,
    new: 34,
    retainedChurned: -22,
    reactivatedChurned: -9,
    newChurned: -15,
  },
  {
    week: '2026-01-12',
    retained: 128,
    reactivated: 22,
    new: 41,
    retainedChurned: -25,
    reactivatedChurned: -11,
    newChurned: -18,
  },
  {
    week: '2026-01-19',
    retained: 131,
    reactivated: 19,
    new: 38,
    retainedChurned: -24,
    reactivatedChurned: -12,
    newChurned: -16,
  },
  {
    week: '2026-01-26',
    retained: 137,
    reactivated: 25,
    new: 46,
    retainedChurned: -27,
    reactivatedChurned: -10,
    newChurned: -20,
  },
  {
    week: '2026-02-02',
    retained: 142,
    reactivated: 21,
    new: 43,
    retainedChurned: -29,
    reactivatedChurned: -13,
    newChurned: -19,
  },
  {
    week: '2026-02-09',
    retained: 150,
    reactivated: 27,
    new: 52,
    retainedChurned: -28,
    reactivatedChurned: -12,
    newChurned: -22,
  },
  {
    week: '2026-02-16',
    retained: 155,
    reactivated: 24,
    new: 49,
    retainedChurned: -31,
    reactivatedChurned: -14,
    newChurned: -21,
  },
  {
    week: '2026-02-23',
    retained: 158,
    reactivated: 14,
    new: 27,
    retainedChurned: null,
    reactivatedChurned: null,
    newChurned: null,
  },
];

type GrowthRow = (typeof growth)[number];

const gain = (percent: number) => `color-mix(in oklab, var(--cl-color-chart-1) ${percent}%, white)`;
const faintText = 'color-mix(in oklab, var(--cl-color-foreground-secondary) 50%, var(--cl-color-surface))';

const growthSeries: ChartSeries<GrowthRow>[] = [
  { key: 'retained', label: 'Retained', color: `var(--users-retained, ${gain(100)})`, value: row => row.retained },
  {
    key: 'reactivated',
    label: 'Reactivated',
    color: `var(--users-reactivated, ${gain(60)})`,
    value: row => row.reactivated,
  },
  { key: 'new', label: 'New', color: `var(--users-new, ${gain(30)})`, value: row => row.new },
  {
    key: 'retainedChurned',
    label: 'Retained churned',
    color: `var(--churned-retained, var(--cl-color-foreground))`,
    value: row => row.retainedChurned,
  },
  {
    key: 'reactivatedChurned',
    label: 'Reactivated churned',
    color: `var(--churned-reactivated, var(--cl-color-foreground-secondary))`,
    value: row => row.reactivatedChurned,
  },
  {
    key: 'newChurned',
    label: 'New churned',
    color: `var(--churned-new, ${faintText})`,
    value: row => row.newChurned,
  },
];

const getWeek = (row: GrowthRow) => row.week;

const growthProjection: BarChartProjection = {
  category: '2026-02-23',
  value: 245,
  label: 'Projected',
  description: 'Projected active users for the week in progress',
};

export function Stacked() {
  return (
    <BarChart.Root
      aria-label='Weekly active users'
      data={growth}
      index={getWeek}
      series={growthSeries}
      formatCategory={formatWeek}
      projection={growthProjection}
    >
      <BarChart.Legend />
      <BarChart.Plot>
        <BarChart.Grid />
        <BarChart.Bars />
        <BarChart.YAxis />
        <BarChart.XAxis ticks='calendar' />
        <BarChart.Tooltip />
      </BarChart.Plot>
    </BarChart.Root>
  );
}

type Weekday = { day: string; violet: number; sky: number; orange: number; cyan: number; gold: number; steel: number };

const weekdays: Weekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((day, i) => ({
  day,
  violet: 12 + i,
  sky: 10 + ((i * 3) % 5),
  orange: 9 + ((i * 2) % 4),
  cyan: 11 - i,
  gold: 8 + ((i * 4) % 6),
  steel: 10 + (i % 3),
}));

const palette: ChartSeries<Weekday>[] = [
  { key: 'violet', label: 'Slot 1', color: 1, value: day => day.violet },
  { key: 'sky', label: 'Slot 2', color: 2, value: day => day.sky },
  { key: 'orange', label: 'Slot 3', color: 3, value: day => day.orange },
  { key: 'cyan', label: 'Slot 4', color: 4, value: day => day.cyan },
  { key: 'gold', label: 'Slot 5', color: 5, value: day => day.gold },
  { key: 'steel', label: 'Slot 6', color: 6, value: day => day.steel },
];

const getWeekday = (day: Weekday) => day.day;

export function Palette() {
  return (
    <BarChart.Root
      aria-label='The six palette slots'
      data={weekdays}
      index={getWeekday}
      series={palette}
    />
  );
}

export function Highlight() {
  const [highlight, setHighlight] = useState<BarChartHighlight | null>(null);
  return (
    <BarChart.Root
      aria-label='Weekly active users'
      data={growth}
      index={getWeek}
      series={growthSeries}
      formatCategory={formatWeek}
      highlight={highlight}
      onActivate={({ category, section }) =>
        setHighlight(current =>
          current?.category === category && current.section === section ? null : { category, section },
        )
      }
    >
      <BarChart.Legend />
      <BarChart.Plot>
        <BarChart.Grid />
        <BarChart.Bars />
        <BarChart.YAxis />
        <BarChart.XAxis ticks='calendar' />
        <BarChart.Tooltip />
      </BarChart.Plot>
    </BarChart.Root>
  );
}

export function CustomLayout() {
  return (
    <BarChart.Root
      aria-label='Weekly active users'
      data={growth}
      index={getWeek}
      series={growthSeries}
      formatCategory={formatWeek}
      projection={growthProjection}
      tooltip={({ active, ...content }) => (
        <BarChart.TooltipContent
          {...content}
          metrics={[
            ...content.metrics,
            { label: 'Active users', value: active.datum.retained + active.datum.reactivated + active.datum.new },
          ]}
        />
      )}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 16 }}>
        <BarChart.Legend />
        <Button
          variant='outline'
          size='sm'
        >
          Export
        </Button>
      </div>
      <BarChart.Plot>
        <BarChart.Grid />
        <BarChart.Bars />
        <BarChart.XAxis ticks='calendar' />
        <BarChart.Tooltip />
      </BarChart.Plot>
    </BarChart.Root>
  );
}

function PlacedTooltip({ month, children }: { month: string; children: ReactNode }) {
  const placed = { category: month, section: 'positive' } as const;
  const [selection, setSelection] = useState<BarSelection>(placed);
  return (
    <figure style={{ margin: 0, width: 312 }}>
      <BarChart.Root
        aria-label={`Active agents by month, ${formatMonth(month, 'axis')} selected`}
        data={monthlyAgents}
        index={getMonth}
        series={agentsByMonth}
        formatCategory={formatMonth}
        height={220}
        selection={selection}
        onSelectionChange={next => setSelection(next ?? placed)}
      >
        <BarChart.Plot />
      </BarChart.Root>
      <figcaption style={{ textAlign: 'center', fontSize: 13 }}>{children}</figcaption>
    </figure>
  );
}

export function TooltipPlacement() {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '88px 24px', width: '100%' }}>
      <PlacedTooltip month='2026-09-01'>Right, the first choice</PlacedTooltip>
      <PlacedTooltip month='2026-11-01'>Left, without room on the right</PlacedTooltip>
      <PlacedTooltip month='2026-10-01'>Above, without room on either side</PlacedTooltip>
    </div>
  );
}

export function Empty() {
  return (
    <BarChart.Root
      aria-label='Active agents by day'
      data={[]}
      index={getDay}
      series={agentsByDay}
      formatCategory={formatDay}
    />
  );
}

export function RenderError() {
  const root = useRef<HTMLDivElement>(null);
  return (
    <div style={{ display: 'grid', gap: 12, justifyItems: 'start', width: '100%' }}>
      <Button
        variant='outline'
        size='sm'
        onClick={() => root.current?.querySelector('canvas')?.dispatchEvent(new Event('contextlost'))}
      >
        Lose the Canvas context
      </Button>
      <BarChart.Root
        ref={root}
        aria-label='Active agents by day'
        data={dailyAgents}
        index={getDay}
        series={agentsByDay}
        formatCategory={formatDay}
      />
    </div>
  );
}

export function DarkMode() {
  return (
    <div
      style={{
        colorScheme: 'dark',
        background: 'var(--cl-color-surface)',
        color: 'var(--cl-color-foreground)',
        padding: 16,
        borderRadius: 8,
        width: '100%',
      }}
    >
      <BarChart.Root
        aria-label='Weekly active users'
        data={growth}
        index={getWeek}
        series={growthSeries}
        formatCategory={formatWeek}
        projection={growthProjection}
      >
        <BarChart.Legend />
        <BarChart.Plot>
          <BarChart.Grid />
          <BarChart.Bars />
          <BarChart.YAxis />
          <BarChart.XAxis ticks='calendar' />
          <BarChart.Tooltip />
        </BarChart.Plot>
      </BarChart.Root>
    </div>
  );
}
