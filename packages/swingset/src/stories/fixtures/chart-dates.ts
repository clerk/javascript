import type { ChartFormatPlace } from '@clerk/mosaic/components/chart';

const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options });

const shortDay = part({ month: 'short', day: 'numeric' });
const shortMonth = part({ month: 'short', year: 'numeric' });
const longMonth = part({ month: 'long', year: 'numeric' });
const monthName = part({ month: 'long' });

const ordinals = new Intl.PluralRules('en-US', { type: 'ordinal' });
const suffixes: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'st', two: 'nd', few: 'rd' };

function longDay(date: Date) {
  const day = date.getUTCDate();
  return `${monthName.format(date)} ${day}${suffixes[ordinals.select(day)] ?? 'th'}, ${date.getUTCFullYear()}`;
}

/** Names periods as the Clerk Dashboard does: `Nov 4` on the axis and `November 4th, 2026` in the tooltip. */
export const formatDay = (key: string, place: ChartFormatPlace) => {
  const date = new Date(key);
  return place === 'axis' ? shortDay.format(date) : longDay(date);
};

export const formatWeek = (key: string, place: ChartFormatPlace) =>
  place === 'axis' ? formatDay(key, place) : `Week of ${formatDay(key, place)}`;

export const formatMonth = (key: string, place: ChartFormatPlace) =>
  (place === 'axis' ? shortMonth : longMonth).format(new Date(key));
