/**
 * Pure helpers that turn a Season's Game list into the groups the admin
 * dashboard shows. Kept free of React and the network so they are easy to test.
 *
 * Game dates arrive as ISO date-times at UTC midnight (e.g.
 * `2025-01-15T00:00:00.000Z`), so the calendar date is the first 10 characters.
 */
import type { GameSummary, SeasonSummary } from '../../api/index.js';

/** Calendar date (YYYY-MM-DD) of a Game. */
export function gameDay(game: Pick<GameSummary, 'date'>): string {
  return game.date.slice(0, 10);
}

/** Today's date in the browser's local time zone, as YYYY-MM-DD. */
export function localToday(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Add whole days to a YYYY-MM-DD string (calendar math, no time zone drift). */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

function byDateThenTime(a: GameSummary, b: GameSummary): number {
  return (
    gameDay(a).localeCompare(gameDay(b)) ||
    (a.startTime ?? '').localeCompare(b.startTime ?? '') ||
    a.id.localeCompare(b.id)
  );
}

export interface GameGroups {
  /** Official, non-cancelled games on `today`. */
  today: GameSummary[];
  /** Official, scheduled games in the next `upcomingDays` days (after today). */
  upcoming: GameSummary[];
  /** Official games dated before today that are still "scheduled" (no score yet). */
  needsScore: GameSummary[];
  /** Most recent completed games, newest first. */
  recentResults: GameSummary[];
  /** Games still in the draft schedule (not yet visible to the public). */
  drafts: GameSummary[];
  completed: number;
  cancelled: number;
  /** Games excluding cancelled ones. */
  total: number;
}

export function groupGames(
  games: GameSummary[],
  today: string,
  options: { upcomingDays?: number; recentLimit?: number } = {},
): GameGroups {
  const upcomingDays = options.upcomingDays ?? 7;
  const recentLimit = options.recentLimit ?? 5;
  const horizon = addDays(today, upcomingDays);

  const drafts = games.filter((g) => g.scheduleState === 'draft' && g.status !== 'cancelled');
  const official = games.filter((g) => g.scheduleState === 'official');
  const live = official.filter((g) => g.status !== 'cancelled');

  return {
    today: live.filter((g) => gameDay(g) === today).sort(byDateThenTime),
    upcoming: live
      .filter((g) => g.status === 'scheduled' && gameDay(g) > today && gameDay(g) <= horizon)
      .sort(byDateThenTime),
    needsScore: live
      .filter((g) => g.status === 'scheduled' && gameDay(g) < today)
      .sort(byDateThenTime),
    recentResults: live
      .filter((g) => g.status === 'completed')
      .sort((a, b) => byDateThenTime(b, a))
      .slice(0, recentLimit),
    drafts: drafts.sort(byDateThenTime),
    completed: live.filter((g) => g.status === 'completed').length,
    cancelled: official.filter((g) => g.status === 'cancelled').length,
    total: live.length,
  };
}

/**
 * Choose the Season the dashboard shows first: the open Season whose date range
 * contains `today`, else the latest-starting open Season, else the latest Season.
 */
export function pickDefaultSeason(seasons: SeasonSummary[], today: string): SeasonSummary | null {
  if (seasons.length === 0) return null;
  const latestFirst = [...seasons].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const open = latestFirst.filter((s) => !s.closed);
  const current = open.find(
    (s) => s.startDate.slice(0, 10) <= today && today <= s.endDate.slice(0, 10),
  );
  return current ?? open[0] ?? latestFirst[0] ?? null;
}

/** Format a YYYY-MM-DD date for display without time zone shifting. */
export function formatDay(day: string): string {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
