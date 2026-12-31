import { describe, expect, it, vi } from 'vitest';

vi.mock('../../db/client.js', () => ({ db: {}, sql: {} }));

import { choosePublicDefault } from './public.js';
import type { Season } from '../../domain/types.js';

const season = (id: string, start: string, end: string, extra: Partial<Season> = {}): Season => ({
  id,
  leagueId: 'l1',
  name: id,
  startDate: new Date(`${start}T00:00:00Z`),
  endDate: new Date(`${end}T00:00:00Z`),
  closed: false,
  publicDefault: false,
  ...extra,
});

const today = new Date('2027-05-15T12:00:00Z');

describe('choosePublicDefault', () => {
  it('prefers the Season an Administrator set as the public default', () => {
    const seasons = [
      season('current', '2027-05-01', '2027-06-30'),
      season('old', '2026-01-01', '2026-03-01', { closed: true, publicDefault: true }),
    ];
    expect(choosePublicDefault(seasons, today)?.id).toBe('old');
  });

  it('falls back to the open Season running today', () => {
    const seasons = [
      season('next', '2027-08-01', '2027-09-30'),
      season('current', '2027-05-01', '2027-06-30'),
      season('past', '2027-01-01', '2027-03-01', { closed: true }),
    ];
    expect(choosePublicDefault(seasons, today)?.id).toBe('current');
  });

  it('then the latest-starting open Season, then the latest Season', () => {
    expect(
      choosePublicDefault(
        [season('a', '2027-01-01', '2027-02-01'), season('b', '2027-08-01', '2027-09-01')],
        today,
      )?.id,
    ).toBe('b');
    expect(
      choosePublicDefault(
        [
          season('a', '2026-01-01', '2026-02-01', { closed: true }),
          season('b', '2027-01-01', '2027-02-01', { closed: true }),
        ],
        today,
      )?.id,
    ).toBe('b');
  });

  it('returns null when there are no Seasons', () => {
    expect(choosePublicDefault([], today)).toBeNull();
  });
});
