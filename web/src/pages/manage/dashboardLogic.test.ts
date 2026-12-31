import { describe, it, expect } from 'vitest';
import type { GameSummary, SeasonSummary } from '../../api/index.js';
import { addDays, groupGames, localToday, pickDefaultSeason } from './dashboardLogic.js';

function game(id: string, day: string, over: Partial<GameSummary> = {}): GameSummary {
  return {
    id,
    date: `${day}T00:00:00.000Z`,
    startTime: '18:00',
    durationMinutes: 60,
    venue: 'Gym',
    status: 'scheduled',
    scheduleState: 'official',
    homeTeamId: 'h',
    homeTeamName: 'Home',
    awayTeamId: 'a',
    awayTeamName: 'Away',
    playoffRoundId: null,
    seriesId: null,
    homeScore: null,
    awayScore: null,
    ...over,
  };
}

function season(id: string, start: string, end: string, closed = false): SeasonSummary {
  return {
    id,
    name: id,
    publicDefault: false,
    startDate: `${start}T00:00:00.000Z`,
    endDate: `${end}T00:00:00.000Z`,
    closed,
  };
}

describe('dashboardLogic', () => {
  it('formats local today and adds days across month ends', () => {
    expect(localToday(new Date(2025, 0, 5))).toBe('2025-01-05');
    expect(addDays('2025-01-30', 3)).toBe('2025-02-02');
  });

  it('groups games into today, upcoming, needs-score, recent and drafts', () => {
    const today = '2025-03-10';
    const groups = groupGames(
      [
        game('t1', today, { startTime: '20:00' }),
        game('t2', today, { startTime: '18:00' }),
        game('u1', '2025-03-12'),
        game('far', '2025-04-01'),
        game('late', '2025-03-08'),
        game('done1', '2025-03-05', { status: 'completed', homeScore: 1, awayScore: 2 }),
        game('done2', '2025-03-07', { status: 'completed', homeScore: 3, awayScore: 2 }),
        game('x', today, { status: 'cancelled' }),
        game('d', '2025-03-15', { scheduleState: 'draft' }),
      ],
      today,
    );
    expect(groups.today.map((g) => g.id)).toEqual(['t2', 't1']);
    expect(groups.upcoming.map((g) => g.id)).toEqual(['u1']);
    expect(groups.needsScore.map((g) => g.id)).toEqual(['late']);
    expect(groups.recentResults.map((g) => g.id)).toEqual(['done2', 'done1']);
    expect(groups.drafts.map((g) => g.id)).toEqual(['d']);
    expect(groups.completed).toBe(2);
    expect(groups.cancelled).toBe(1);
  });

  it('prefers the open season containing today, then latest open, then latest', () => {
    const today = '2025-03-10';
    const current = season('current', '2025-01-01', '2025-06-30');
    const future = season('future', '2025-09-01', '2025-12-31');
    const old = season('old', '2024-01-01', '2024-06-30', true);
    expect(pickDefaultSeason([old, future, current], today)?.id).toBe('current');
    expect(pickDefaultSeason([old, future], today)?.id).toBe('future');
    expect(pickDefaultSeason([old], today)?.id).toBe('old');
    expect(pickDefaultSeason([], today)).toBeNull();
  });
});
