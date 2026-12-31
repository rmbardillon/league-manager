import { describe, expect, it, vi } from 'vitest';

vi.mock('../../db/client.js', () => ({ db: {}, sql: {} }));

import { compareLeaders, emptyStatLine, type SeasonPlayerStatsRow } from './publicStats.js';

const row = (name: string, gamesPlayed: number, points: number): SeasonPlayerStatsRow => ({
  playerId: name,
  name,
  teamId: null,
  teamName: '',
  gamesPlayed,
  totals: { ...emptyStatLine(), Points: points },
});

describe('compareLeaders', () => {
  it('orders by points per game, not total points', () => {
    const rows = [row('volume', 10, 100), row('efficient', 2, 30), row('mid', 4, 48)];
    expect(rows.sort(compareLeaders).map((r) => r.name)).toEqual(['efficient', 'mid', 'volume']);
  });

  it('breaks per-game ties by total points, then name', () => {
    const rows = [row('b', 2, 20), row('a', 2, 20), row('more', 4, 40)];
    expect(rows.sort(compareLeaders).map((r) => r.name)).toEqual(['more', 'a', 'b']);
  });
});
