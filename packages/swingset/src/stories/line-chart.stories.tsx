'use client';

import {
  type ChartFormatPlace,
  type ChartSeries,
  LineChart,
  type LineChartSeries,
} from '@clerk/mosaic/components/chart';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

export { default as __source } from './line-chart.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  status: 'wip',
  title: 'LineChart',
  label: 'Line Chart',
  source: 'packages/mosaic/src/components/chart/index.ts',
};

const dailyUsers = [
  412, 438, 451, 447, 390, 372, 468, 492, 510, 503, 488, 421, 409, 527, 549, 562, 558, 541, 467, 452, 583, 604, 617,
  609, 590, 512, 498, 634, 655, 671,
].map((users, i) => ({ day: new Date(Date.UTC(2026, 9, 27 + i)).toISOString().slice(0, 10), users }));

type DayRow = (typeof dailyUsers)[number];

const usersByDay: ChartSeries<DayRow>[] = [{ key: 'users', label: 'Active users', color: 1, value: row => row.users }];

const getDay = (row: DayRow) => row.day;

export function Default() {
  return (
    <LineChart.Root
      aria-label='Active users by day'
      data={dailyUsers}
      index={getDay}
      series={usersByDay}
    />
  );
}

const weeklySignIns = [
  { week: '2026-01-05', google: 420, password: 310, passkey: 40 },
  { week: '2026-01-12', google: 455, password: 298, passkey: 62 },
  { week: '2026-01-19', google: 448, password: 305, passkey: 88 },
  { week: '2026-01-26', google: 502, password: 281, passkey: 121 },
  { week: '2026-02-02', google: 531, password: 268, passkey: 165 },
  { week: '2026-02-09', google: 524, password: 259, passkey: 214 },
  { week: '2026-02-16', google: 566, password: 240, passkey: 268 },
  { week: '2026-02-23', google: 590, password: 228, passkey: 331 },
];

type SignInRow = (typeof weeklySignIns)[number];

const signInsByMethod: ChartSeries<SignInRow>[] = [
  { key: 'google', label: 'Google', color: 1, value: row => row.google },
  { key: 'password', label: 'Password', color: 3, value: row => row.password },
  { key: 'passkey', label: 'Passkey', color: 5, value: row => row.passkey },
];

const getWeek = (row: SignInRow) => row.week;

export function MultipleSeries() {
  return (
    <LineChart.Root
      aria-label='Sign-ins by method'
      data={weeklySignIns}
      index={getWeek}
      series={signInsByMethod}
    />
  );
}

const latency = [182, 190, 176, null, null, 240, null, 214, 205, 198, 187, 210, null].map((p95, i) => ({
  hour: new Date(Date.UTC(2026, 10, 24, 8 + i)).toISOString(),
  p95,
}));

type LatencyRow = (typeof latency)[number];

const p95Latency: ChartSeries<LatencyRow>[] = [{ key: 'p95', label: 'p95 latency', color: 1, value: row => row.p95 }];

const getHour = (row: LatencyRow) => row.hour;
const hourName = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hour: 'numeric' });
const formatHour = (key: string) => hourName.format(new Date(key));
const formatMs = (value: number, place: ChartFormatPlace) => (place === 'axis' ? `${value}` : `${value} ms`);

export function MissingValues() {
  return (
    <LineChart.Root
      aria-label='Tool call latency by hour'
      data={latency}
      index={getHour}
      series={p95Latency}
      formatCategory={formatHour}
      formatValue={formatMs}
    />
  );
}

const retention = [
  { week: 0, september: 100, october: 100, november: 100, goal: 100 },
  { week: 1, september: 71, october: 74, november: 78, goal: 66 },
  { week: 2, september: 60, october: 65, november: 70, goal: 58 },
  { week: 3, september: 54, october: 58, november: 64, goal: 53 },
  { week: 4, september: 49, october: 54, november: null, goal: 49 },
  { week: 5, september: 46, october: 51, november: null, goal: 46 },
  { week: 6, september: 43, october: null, november: null, goal: 44 },
  { week: 7, september: 41, october: null, november: null, goal: 42 },
  { week: 8, september: 40, october: null, november: null, goal: 40 },
];

type RetentionRow = (typeof retention)[number];

const cohorts: LineChartSeries<RetentionRow>[] = [
  { key: 'november', label: 'Nov cohort', color: 1, value: row => row.november },
  { key: 'october', label: 'Oct cohort', color: 3, value: row => row.october },
  { key: 'september', label: 'Sep cohort', color: 5, value: row => row.september },
  {
    key: 'goal',
    label: '40% goal',
    color: 'var(--cl-color-foreground-secondary)',
    dashed: true,
    value: row => row.goal,
  },
];

const getRetentionWeek = (row: RetentionRow) => `Week ${row.week}`;
const formatPercent = (value: number) => `${value}%`;

export function GoalLine() {
  return (
    <LineChart.Root
      aria-label='Weekly cohort retention'
      data={retention}
      index={getRetentionWeek}
      series={cohorts}
      formatValue={formatPercent}
    />
  );
}

export function Sparkline() {
  return (
    <div style={{ width: 96 }}>
      <LineChart.Root
        aria-label='Active users over the last 30 days'
        data={dailyUsers}
        index={getDay}
        series={usersByDay}
        height={24}
      >
        <LineChart.Plot>
          <LineChart.Lines />
        </LineChart.Plot>
      </LineChart.Root>
    </div>
  );
}

export function CustomLayout() {
  const [day, setDay] = useState<string | null>(null);
  const shown = dailyUsers.find(row => row.day === day) ?? dailyUsers.at(-1);
  return (
    <LineChart.Root
      aria-label='Active users by day'
      data={dailyUsers}
      index={getDay}
      series={usersByDay}
      height={240}
      onSelectionChange={selection => setDay(selection?.category ?? null)}
      tooltip={({ heading }) => <LineChart.TooltipContent heading={heading} />}
    >
      <div style={{ display: 'grid', gap: 4 }}>
        <span>Active users</span>
        <strong style={{ fontSize: 28, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{shown?.users}</strong>
      </div>
      <LineChart.Plot>
        <LineChart.Grid />
        <LineChart.Lines />
        <LineChart.XAxis ticks='calendar' />
        <LineChart.Tooltip />
      </LineChart.Plot>
    </LineChart.Root>
  );
}

export function Empty() {
  return (
    <LineChart.Root
      aria-label='Active users by day'
      data={[]}
      index={getDay}
      series={usersByDay}
    />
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
      <LineChart.Root
        aria-label='Weekly cohort retention'
        data={retention}
        index={getRetentionWeek}
        series={cohorts}
        formatValue={formatPercent}
      />
    </div>
  );
}
