/**
 * Public player statistics (no sign-in required).
 *
 *   - GET /public/seasons/:seasonId/player-stats
 *       Every player with recorded stats in the Season's completed games:
 *       games played plus season totals. Clients derive per-game averages.
 *       Ordered by points per game, then total points, then name.
 *
 *   - GET /public/players/:playerId
 *       A player's profile: teams they have been on, a per-season summary
 *       (games played + totals), and a game log of every completed game they
 *       have stats in, newest first.
 *
 * Only completed, official Games count. A player "played" a Game when at least
 * one Statistic is recorded for them in it (the same rule as the box score's
 * DNP). A player's team in a Game is whichever participating Team they are
 * rostered on.
 */
import { NotFoundError } from '../../domain/errors.js';
import type { Game, Season, Statistic, StatisticType, Team } from '../../domain/types.js';
import type { Executor } from '../../repositories/executor.js';
import {
  gameRepository,
  playerRepository,
  rosterAssignmentRepository,
  scoreRepository,
  seasonRepository,
  statisticRepository,
  teamRepository,
} from '../../repositories/index.js';
import { playerService } from '../../services/playerService.js';

/** Stat values keyed by type (totals, or one game's line). */
export type StatLine = Record<StatisticType, number>;

export const STAT_TYPES: StatisticType[] = [
  'Points',
  'Three_Pointers_Made',
  'Rebounds',
  'Assists',
  'Steals',
  'Blocks',
];

export function emptyStatLine(): StatLine {
  return Object.fromEntries(STAT_TYPES.map((t) => [t, 0])) as StatLine;
}

function addInto(target: StatLine, source: StatLine): void {
  for (const t of STAT_TYPES) target[t] += source[t];
}

const isCountedGame = (game: Game): boolean =>
  game.status === 'completed' && game.scheduleState === 'official';

const isoDate = (d: Date): string => d.toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// Season leaderboard
// ---------------------------------------------------------------------------

export interface SeasonPlayerStatsRow {
  playerId: string;
  name: string;
  /** Team the player is rostered on in this Season ('' when no longer rostered). */
  teamId: string | null;
  teamName: string;
  gamesPlayed: number;
  totals: StatLine;
}

export interface SeasonPlayerStatsPayload {
  seasonId: string;
  seasonName: string;
  players: SeasonPlayerStatsRow[];
  message?: string;
}

/** Order rows by points per game, then total points, then name (pure). */
export function compareLeaders(a: SeasonPlayerStatsRow, b: SeasonPlayerStatsRow): number {
  const ppg = (r: SeasonPlayerStatsRow) => (r.gamesPlayed ? r.totals.Points / r.gamesPlayed : 0);
  return ppg(b) - ppg(a) || b.totals.Points - a.totals.Points || a.name.localeCompare(b.name);
}

export async function buildSeasonPlayerStats(
  seasonId: string,
  ex: Executor,
): Promise<SeasonPlayerStatsPayload> {
  const season = await seasonRepository.findById(seasonId, ex);
  if (!season) throw new NotFoundError('The specified Season does not exist.', { seasonId });

  const [teams, games, players] = await Promise.all([
    teamRepository.listBySeason(seasonId, ex),
    gameRepository.listBySeason(seasonId, ex),
    playerRepository.list(ex),
  ]);
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const playerName = new Map(players.map((p) => [p.id, p.name]));

  // Player -> their Team in this Season.
  const teamOf = new Map<string, string>();
  for (const team of teams) {
    for (const a of await rosterAssignmentRepository.listByTeam(team.id, ex)) {
      teamOf.set(a.playerId, team.id);
    }
  }

  const rows = new Map<string, { games: Set<string>; totals: StatLine }>();
  for (const game of games.filter(isCountedGame)) {
    for (const stat of await statisticRepository.listByGame(game.id, ex)) {
      const row = rows.get(stat.playerId) ?? { games: new Set<string>(), totals: emptyStatLine() };
      row.games.add(game.id);
      row.totals[stat.type] += stat.value;
      rows.set(stat.playerId, row);
    }
  }

  const result: SeasonPlayerStatsRow[] = [...rows.entries()].map(([playerId, row]) => {
    const teamId = teamOf.get(playerId) ?? null;
    return {
      playerId,
      name: playerName.get(playerId) ?? 'Unknown player',
      teamId,
      teamName: teamId ? (teamName.get(teamId) ?? '') : '',
      gamesPlayed: row.games.size,
      totals: row.totals,
    };
  });
  result.sort(compareLeaders);

  const payload: SeasonPlayerStatsPayload = { seasonId, seasonName: season.name, players: result };
  if (result.length === 0) {
    payload.message = 'No player statistics have been recorded for this Season yet.';
  }
  return payload;
}

// ---------------------------------------------------------------------------
// Player profile
// ---------------------------------------------------------------------------

export interface PlayerGameLogEntry {
  gameId: string;
  seasonId: string;
  seasonName: string;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  teamId: string | null;
  teamName: string;
  opponentId: string | null;
  opponentName: string;
  home: boolean | null;
  teamScore: number | null;
  opponentScore: number | null;
  stats: StatLine;
}

export interface PlayerSeasonSummary {
  seasonId: string;
  seasonName: string;
  teamId: string | null;
  teamName: string;
  gamesPlayed: number;
  totals: StatLine;
}

export interface PlayerProfilePayload {
  playerId: string;
  name: string;
  /** Rosters the player is on (newest Season first). */
  teams: { teamId: string; teamName: string; seasonId: string; seasonName: string; jerseyNumber: number }[];
  seasons: PlayerSeasonSummary[];
  /** Every completed game with stats, newest first. */
  games: PlayerGameLogEntry[];
  /** Totals across every game in `games`. */
  careerGamesPlayed: number;
  careerTotals: StatLine;
}

export async function buildPlayerProfile(playerId: string, ex: Executor): Promise<PlayerProfilePayload> {
  const player = await playerRepository.findById(playerId, ex);
  if (!player) throw new NotFoundError('The specified Player does not exist.', { playerId });

  const [history, statistics, assignments] = await Promise.all([
    playerService.getPlayerHistory(playerId, ex),
    statisticRepository.listByPlayer(playerId, ex),
    rosterAssignmentRepository.listByPlayer(playerId, ex),
  ]);
  const rosteredTeamIds = new Set(assignments.map((a) => a.teamId));

  const byGame = new Map<string, Statistic[]>();
  for (const s of statistics) byGame.set(s.gameId, [...(byGame.get(s.gameId) ?? []), s]);

  const seasonCache = new Map<string, Season | null>();
  const teamCache = new Map<string, Team | null>();
  const season = async (id: string) => {
    if (!seasonCache.has(id)) seasonCache.set(id, await seasonRepository.findById(id, ex));
    return seasonCache.get(id) ?? null;
  };
  const team = async (id: string) => {
    if (!teamCache.has(id)) teamCache.set(id, await teamRepository.findById(id, ex));
    return teamCache.get(id) ?? null;
  };

  const games: PlayerGameLogEntry[] = [];
  for (const [gameId, stats] of byGame) {
    const game = await gameRepository.findById(gameId, ex);
    if (!game || !isCountedGame(game)) continue;
    const score = await scoreRepository.findByGame(gameId, ex);
    const line = emptyStatLine();
    for (const s of stats) line[s.type] = s.value;

    const home = rosteredTeamIds.has(game.homeTeamId)
      ? true
      : rosteredTeamIds.has(game.awayTeamId)
        ? false
        : null;
    const teamId = home === null ? null : home ? game.homeTeamId : game.awayTeamId;
    const opponentId = home === null ? null : home ? game.awayTeamId : game.homeTeamId;
    games.push({
      gameId,
      seasonId: game.seasonId,
      seasonName: (await season(game.seasonId))?.name ?? '',
      date: isoDate(game.date),
      teamId,
      teamName: teamId ? ((await team(teamId))?.name ?? '') : '',
      opponentId,
      opponentName: opponentId ? ((await team(opponentId))?.name ?? '') : '',
      home,
      teamScore: score && home !== null ? (home ? score.homeScore : score.awayScore) : null,
      opponentScore: score && home !== null ? (home ? score.awayScore : score.homeScore) : null,
      stats: line,
    });
  }
  games.sort((a, b) => b.date.localeCompare(a.date) || a.gameId.localeCompare(b.gameId));

  const perSeason = new Map<string, PlayerSeasonSummary>();
  const careerTotals = emptyStatLine();
  for (const g of games) {
    const summary =
      perSeason.get(g.seasonId) ??
      {
        seasonId: g.seasonId,
        seasonName: g.seasonName,
        teamId: g.teamId,
        teamName: g.teamName,
        gamesPlayed: 0,
        totals: emptyStatLine(),
      };
    summary.gamesPlayed += 1;
    addInto(summary.totals, g.stats);
    perSeason.set(g.seasonId, summary);
    addInto(careerTotals, g.stats);
  }

  return {
    playerId,
    name: player.name,
    teams: history
      .filter((h) => h.teamName)
      .map((h) => ({
        teamId: h.teamId,
        teamName: h.teamName,
        seasonId: h.seasonId,
        seasonName: h.seasonName,
        jerseyNumber: h.jerseyNumber,
      })),
    // Seasons in the order their latest game appears (newest first).
    seasons: [...perSeason.values()],
    games,
    careerGamesPlayed: games.length,
    careerTotals,
  };
}

// ---------------------------------------------------------------------------
// Teams
// ---------------------------------------------------------------------------

/** A team's results in its Season's completed games. */
export interface TeamRecord {
  gamesPlayed: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
}

const emptyRecord = (): TeamRecord => ({
  gamesPlayed: 0,
  wins: 0,
  losses: 0,
  pointsFor: 0,
  pointsAgainst: 0,
});

/** Win/loss records for every team, from completed official games (pure-ish). */
async function seasonRecords(
  games: Game[],
  ex: Executor,
): Promise<Map<string, TeamRecord>> {
  const records = new Map<string, TeamRecord>();
  const rec = (id: string) => {
    if (!records.has(id)) records.set(id, emptyRecord());
    return records.get(id)!;
  };
  for (const game of games.filter(isCountedGame)) {
    const score = await scoreRepository.findByGame(game.id, ex);
    if (!score) continue;
    const home = rec(game.homeTeamId);
    const away = rec(game.awayTeamId);
    home.gamesPlayed += 1;
    away.gamesPlayed += 1;
    home.pointsFor += score.homeScore;
    home.pointsAgainst += score.awayScore;
    away.pointsFor += score.awayScore;
    away.pointsAgainst += score.homeScore;
    if (score.homeScore > score.awayScore) {
      home.wins += 1;
      away.losses += 1;
    } else if (score.awayScore > score.homeScore) {
      away.wins += 1;
      home.losses += 1;
    }
  }
  return records;
}

export interface SeasonTeamsRow {
  teamId: string;
  name: string;
  rosterSize: number;
  record: TeamRecord;
}

export interface SeasonTeamsPayload {
  seasonId: string;
  seasonName: string;
  teams: SeasonTeamsRow[];
  message?: string;
}

/** Every team in a Season with its record, alphabetically. */
export async function buildSeasonTeams(seasonId: string, ex: Executor): Promise<SeasonTeamsPayload> {
  const season = await seasonRepository.findById(seasonId, ex);
  if (!season) throw new NotFoundError('The specified Season does not exist.', { seasonId });
  const [teams, games] = await Promise.all([
    teamRepository.listBySeason(seasonId, ex),
    gameRepository.listBySeason(seasonId, ex),
  ]);
  const records = await seasonRecords(games, ex);
  const rows: SeasonTeamsRow[] = [];
  for (const team of teams) {
    rows.push({
      teamId: team.id,
      name: team.name,
      rosterSize: (await rosterAssignmentRepository.listByTeam(team.id, ex)).length,
      record: records.get(team.id) ?? emptyRecord(),
    });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name));
  const payload: SeasonTeamsPayload = { seasonId, seasonName: season.name, teams: rows };
  if (rows.length === 0) payload.message = 'No teams are registered for this Season yet.';
  return payload;
}

export interface TeamPlayerRow {
  playerId: string;
  name: string;
  jerseyNumber: number;
  gamesPlayed: number;
  totals: StatLine;
}

export interface TeamGameEntry {
  gameId: string;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  startTime: string | null;
  venue: string | null;
  opponentId: string;
  opponentName: string;
  home: boolean;
  status: 'scheduled' | 'completed';
  teamScore: number | null;
  opponentScore: number | null;
}

export interface TeamPagePayload {
  teamId: string;
  name: string;
  seasonId: string;
  seasonName: string;
  record: TeamRecord;
  /** Rostered players with their season stats; players who have not played have 0 GP. */
  players: TeamPlayerRow[];
  /** Sum of the players' season totals. */
  totals: StatLine;
  /** The team's official, non-cancelled games in date order. */
  games: TeamGameEntry[];
}

/** A team's page: record, roster with season stats, and its games. */
export async function buildTeamPage(teamId: string, ex: Executor): Promise<TeamPagePayload> {
  const team = await teamRepository.findById(teamId, ex);
  if (!team) throw new NotFoundError('The specified Team does not exist.', { teamId });
  const [season, teams, games, roster] = await Promise.all([
    seasonRepository.findById(team.seasonId, ex),
    teamRepository.listBySeason(team.seasonId, ex),
    gameRepository.listBySeason(team.seasonId, ex),
    playerService.getTeamRoster(teamId, ex),
  ]);
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const record = (await seasonRecords(games, ex)).get(teamId) ?? emptyRecord();

  const rosterIds = new Set(roster.map((r) => r.playerId));
  const perPlayer = new Map<string, { games: Set<string>; totals: StatLine }>();
  const teamGames = games.filter(
    (g) => (g.homeTeamId === teamId || g.awayTeamId === teamId) && g.scheduleState === 'official',
  );
  for (const game of teamGames.filter(isCountedGame)) {
    for (const stat of await statisticRepository.listByGame(game.id, ex)) {
      if (!rosterIds.has(stat.playerId)) continue;
      const row = perPlayer.get(stat.playerId) ?? { games: new Set<string>(), totals: emptyStatLine() };
      row.games.add(game.id);
      row.totals[stat.type] += stat.value;
      perPlayer.set(stat.playerId, row);
    }
  }

  const players: TeamPlayerRow[] = roster.map((r) => {
    const row = perPlayer.get(r.playerId);
    return {
      playerId: r.playerId,
      name: r.name,
      jerseyNumber: r.jerseyNumber,
      gamesPlayed: row?.games.size ?? 0,
      totals: row?.totals ?? emptyStatLine(),
    };
  });
  players.sort(
    (a, b) =>
      (b.gamesPlayed ? b.totals.Points / b.gamesPlayed : -1) -
        (a.gamesPlayed ? a.totals.Points / a.gamesPlayed : -1) ||
      a.jerseyNumber - b.jerseyNumber,
  );
  const totals = emptyStatLine();
  for (const p of players) addInto(totals, p.totals);

  const entries: TeamGameEntry[] = [];
  for (const game of teamGames.filter((g) => g.status !== 'cancelled')) {
    const home = game.homeTeamId === teamId;
    const opponentId = home ? game.awayTeamId : game.homeTeamId;
    const score = game.status === 'completed' ? await scoreRepository.findByGame(game.id, ex) : null;
    entries.push({
      gameId: game.id,
      date: isoDate(game.date),
      startTime: game.startTime,
      venue: game.venue,
      opponentId,
      opponentName: teamName.get(opponentId) ?? '',
      home,
      status: game.status === 'completed' ? 'completed' : 'scheduled',
      teamScore: score ? (home ? score.homeScore : score.awayScore) : null,
      opponentScore: score ? (home ? score.awayScore : score.homeScore) : null,
    });
  }
  entries.sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? ''));

  return {
    teamId,
    name: team.name,
    seasonId: team.seasonId,
    seasonName: season?.name ?? '',
    record,
    players,
    totals,
    games: entries,
  };
}
