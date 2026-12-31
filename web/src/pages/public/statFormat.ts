/**
 * Shared stat columns and formatting for the public stats views (box score,
 * league stats, player page).
 */
import type { BoxScoreLine, StatisticType } from '../../api/index.js';

export const STAT_COLUMNS: { type: StatisticType; label: string; title: string }[] = [
  { type: 'Points', label: 'PTS', title: 'Points' },
  { type: 'Three_Pointers_Made', label: '3PM', title: '3-pointers made' },
  { type: 'Rebounds', label: 'REB', title: 'Rebounds' },
  { type: 'Assists', label: 'AST', title: 'Assists' },
  { type: 'Steals', label: 'STL', title: 'Steals' },
  { type: 'Blocks', label: 'BLK', title: 'Blocks' },
];

/** Whether stats are shown as season totals or per-game averages. */
export type StatMode = 'average' | 'totals';

/** Per-game average of a total (0 when no games). */
export function perGame(total: number, games: number): number {
  return games > 0 ? total / games : 0;
}

/** The value shown for a stat in the given mode. */
export function statValue(totals: BoxScoreLine, type: StatisticType, games: number, mode: StatMode): number {
  return mode === 'totals' ? totals[type] : perGame(totals[type], games);
}

/** Display a stat: whole numbers for totals, one decimal for averages. */
export function formatStat(value: number, mode: StatMode): string {
  return mode === 'totals' ? String(value) : value.toFixed(1);
}

/** Format YYYY-MM-DD for display without time zone drift. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
