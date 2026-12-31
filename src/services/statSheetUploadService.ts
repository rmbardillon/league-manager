/**
 * Stat sheet upload: import a filled-in per-game stat sheet (.xlsx).
 *
 * The workbook is the one produced by the web app's "Stat sheet" download: one
 * worksheet per team with TEAM NAME in B2, a header row starting with
 * "PLAYER NAME", one row per player, and a TOTAL row. Columns are found by
 * their header text, so column order does not matter.
 *
 * Import rules:
 *   - Points = 1st + 2nd + 3rd + 4th QTR points. 3PT MADE, REBOUNDS, ASSISTS,
 *     STEALS and BLOCKS are stored as-is. FOULS (and anything else) is ignored.
 *   - A blank cell counts as 0. A player row that is entirely blank (did not
 *     play) is skipped. Rows without a player name must be blank.
 *   - Every named player must be on that team's roster (case-insensitive).
 *   - All-or-nothing: any problem rejects the whole upload with a list of every
 *     problem found, and nothing is saved.
 *   - On success, in one transaction: the Game's previous Statistics are
 *     replaced by the sheet's, and the final score (sum of each team's points)
 *     is recorded, marking the Game completed (or corrected if it already was).
 */
import * as XLSX from 'xlsx';
import { db } from '../db/client.js';
import {
  BatchValidationError,
  ConstraintError,
  NotFoundError,
} from '../domain/errors.js';
import type { Game, StatisticType } from '../domain/types.js';
import {
  gameRepository,
  scoreRepository,
  statisticRepository,
  teamRepository,
  withTransaction,
  type Executor,
} from '../repositories/index.js';
import { playerService } from './playerService.js';

/** Upper bound for a single stored value (Statistic and Score, Req 6.2 / 8.3). */
const MAX_VALUE = 999;

/** Sheet columns read by the import, keyed by normalized header text. */
const COLUMNS = {
  q1: '1ST QTR POINTS',
  q2: '2ND QTR POINTS',
  q3: '3RD QTR POINTS',
  q4: '4TH QTR POINTS',
  threes: '3PT MADE',
  rebounds: 'REBOUNDS',
  assists: 'ASSISTS',
  steals: 'STEALS',
  blocks: 'BLOCKS',
} as const;
type ColumnKey = keyof typeof COLUMNS;
const COLUMN_KEYS = Object.keys(COLUMNS) as ColumnKey[];

/** Statistic type stored for each non-point column. */
const STORED: { type: StatisticType; key: ColumnKey }[] = [
  { type: 'Three_Pointers_Made', key: 'threes' },
  { type: 'Rebounds', key: 'rebounds' },
  { type: 'Assists', key: 'assists' },
  { type: 'Steals', key: 'steals' },
  { type: 'Blocks', key: 'blocks' },
];

export interface StatSheetProblem {
  /** Worksheet (team) name. */
  sheet: string;
  /** 1-based Excel row number, when the problem is tied to a row. */
  row?: number;
  message: string;
}

/** One player's line parsed from a sheet. */
export interface ParsedPlayerLine {
  row: number;
  name: string;
  values: Record<ColumnKey, number>;
}

/** One worksheet parsed into a team block. */
export interface ParsedTeamSheet {
  sheet: string;
  /** TEAM NAME from B2 (falls back to the worksheet name). */
  teamName: string;
  lines: ParsedPlayerLine[];
}

const normalize = (v: unknown): string =>
  String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

const isBlank = (v: unknown): boolean => v === null || v === undefined || String(v).trim() === '';

/**
 * Parse every worksheet of the uploaded workbook. Pure apart from reading the
 * buffer; returns the team blocks plus every structural/value problem found.
 */
export function parseStatSheet(buffer: Buffer): {
  sheets: ParsedTeamSheet[];
  problems: StatSheetProblem[];
} {
  const problems: StatSheetProblem[] = [];
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'buffer' });
  } catch {
    return {
      sheets: [],
      problems: [{ sheet: '', message: 'The file could not be read as an Excel (.xlsx) workbook.' }],
    };
  }

  const sheets: ParsedTeamSheet[] = [];
  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName]!;
    const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      raw: true,
      defval: null,
      blankrows: true,
    });

    const headerIndex = grid.findIndex((r) => normalize(r?.[0]) === 'PLAYER NAME');
    if (headerIndex === -1) {
      problems.push({ sheet: sheetName, message: 'No "PLAYER NAME" header row was found.' });
      continue;
    }
    const header = (grid[headerIndex] ?? []).map(normalize);
    const colIndex = {} as Record<ColumnKey, number>;
    const missing: string[] = [];
    for (const key of COLUMN_KEYS) {
      const idx = header.indexOf(COLUMNS[key]);
      if (idx === -1) missing.push(COLUMNS[key]);
      colIndex[key] = idx;
    }
    if (missing.length > 0) {
      problems.push({
        sheet: sheetName,
        row: headerIndex + 1,
        message: `Missing column(s): ${missing.join(', ')}. Download a fresh stat sheet from the Games page.`,
      });
      continue;
    }

    const teamCell = grid[1]?.[1];
    const teamName = isBlank(teamCell) ? sheetName : String(teamCell).trim();
    const lines: ParsedPlayerLine[] = [];

    for (let i = headerIndex + 1; i < grid.length; i += 1) {
      const r = grid[i] ?? [];
      const rowNumber = i + 1;
      if (normalize(r[0]) === 'TOTAL') break;

      const cells = COLUMN_KEYS.map((key) => r[colIndex[key]]);
      const hasName = !isBlank(r[0]);
      const allBlank = cells.every(isBlank);
      if (!hasName) {
        if (!allBlank) {
          problems.push({ sheet: sheetName, row: rowNumber, message: 'Row has stats but no player name.' });
        }
        continue;
      }
      if (allBlank) continue; // did not play

      const values = {} as Record<ColumnKey, number>;
      let rowOk = true;
      COLUMN_KEYS.forEach((key, k) => {
        const raw = cells[k];
        if (isBlank(raw)) {
          values[key] = 0;
          return;
        }
        const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
        if (!Number.isInteger(n) || n < 0 || n > MAX_VALUE) {
          rowOk = false;
          problems.push({
            sheet: sheetName,
            row: rowNumber,
            message: `${COLUMNS[key]} must be a whole number from 0 to ${MAX_VALUE} (found "${String(raw)}").`,
          });
          return;
        }
        values[key] = n;
      });
      if (!rowOk) continue;

      const points = values.q1 + values.q2 + values.q3 + values.q4;
      if (points > MAX_VALUE) {
        problems.push({ sheet: sheetName, row: rowNumber, message: `Total points ${points} exceed ${MAX_VALUE}.` });
        continue;
      }
      if (values.threes * 3 > points) {
        problems.push({
          sheet: sheetName,
          row: rowNumber,
          message: `${values.threes} three-pointers made is more than the ${points} points scored allow.`,
        });
        continue;
      }
      lines.push({ row: rowNumber, name: String(r[0]).trim(), values });
    }
    sheets.push({ sheet: sheetName, teamName, lines });
  }
  return { sheets, problems };
}

export interface StatSheetUploadResult {
  gameId: string;
  homeScore: number;
  awayScore: number;
  /** Players with a recorded stat line, per team. */
  homePlayers: number;
  awayPlayers: number;
  statisticsRecorded: number;
  /** True when the Game was already completed and its score was corrected. */
  corrected: boolean;
}

/** A resolved team block ready to persist. */
interface ResolvedTeam {
  teamId: string;
  lines: { playerId: string; values: Record<ColumnKey, number> }[];
  points: number;
}

async function resolveTeams(
  game: Game,
  parsed: ParsedTeamSheet[],
  problems: StatSheetProblem[],
  ex: Executor,
): Promise<{ home: ResolvedTeam; away: ResolvedTeam } | null> {
  const [homeTeam, awayTeam] = await Promise.all([
    teamRepository.findById(game.homeTeamId, ex),
    teamRepository.findById(game.awayTeamId, ex),
  ]);
  const teams = [homeTeam, awayTeam].filter((t) => t !== null);
  const byKey = new Map(teams.map((t) => [t.name.trim().toLowerCase(), t]));

  const assigned = new Map<string, ParsedTeamSheet>(); // teamId -> sheet
  for (const sheet of parsed) {
    const team =
      byKey.get(sheet.teamName.toLowerCase()) ?? byKey.get(sheet.sheet.trim().toLowerCase());
    if (!team) {
      problems.push({
        sheet: sheet.sheet,
        message: `Team "${sheet.teamName}" is not playing in this game (${teams.map((t) => t.name).join(' vs ')}).`,
      });
      continue;
    }
    if (assigned.has(team.id)) {
      problems.push({ sheet: sheet.sheet, message: `Team "${team.name}" appears on more than one sheet.` });
      continue;
    }
    assigned.set(team.id, sheet);
  }
  // A sheet that failed structurally (unreadable file, missing header/columns)
  // is already reported; only call a team "missing" when the structure was fine.
  const structureOk = !problems.some((p) => p.row === undefined || p.message.startsWith('Missing column'));
  for (const team of teams) {
    if (!assigned.has(team.id) && structureOk) {
      problems.push({ sheet: '', message: `No sheet was found for team "${team.name}".` });
    }
  }

  const resolve = async (teamId: string): Promise<ResolvedTeam | null> => {
    const sheet = assigned.get(teamId);
    if (!sheet) return null;
    const teamName = teams.find((t) => t.id === teamId)?.name ?? sheet.teamName;
    const roster = await playerService.getTeamRoster(teamId, ex);
    const byName = new Map<string, string[]>();
    for (const entry of roster) {
      const key = entry.name.trim().toLowerCase();
      byName.set(key, [...(byName.get(key) ?? []), entry.playerId]);
    }
    const seen = new Set<string>();
    const lines: ResolvedTeam['lines'] = [];
    for (const line of sheet.lines) {
      const ids = byName.get(line.name.toLowerCase()) ?? [];
      if (ids.length === 0) {
        problems.push({ sheet: sheet.sheet, row: line.row, message: `"${line.name}" is not on the ${teamName} roster.` });
        continue;
      }
      if (ids.length > 1) {
        problems.push({ sheet: sheet.sheet, row: line.row, message: `More than one rostered player is named "${line.name}".` });
        continue;
      }
      const playerId = ids[0]!;
      if (seen.has(playerId)) {
        problems.push({ sheet: sheet.sheet, row: line.row, message: `"${line.name}" is listed more than once.` });
        continue;
      }
      seen.add(playerId);
      lines.push({ playerId, values: line.values });
    }
    const points = lines.reduce((sum, l) => sum + l.values.q1 + l.values.q2 + l.values.q3 + l.values.q4, 0);
    if (points > MAX_VALUE) {
      problems.push({ sheet: sheet.sheet, message: `Team total ${points} exceeds the maximum score of ${MAX_VALUE}.` });
    }
    return { teamId, lines, points };
  };

  const home = await resolve(game.homeTeamId);
  const away = await resolve(game.awayTeamId);
  return home && away ? { home, away } : null;
}

export const statSheetUploadService = {
  /**
   * Import a stat sheet for a Game (see module doc). Throws
   * {@link BatchValidationError} (422) with `details.problems` listing every
   * problem when the sheet cannot be imported; nothing is saved in that case.
   */
  async importStatSheet(gameId: string, buffer: Buffer): Promise<StatSheetUploadResult> {
    const parsed = parseStatSheet(buffer);
    const problems = [...parsed.problems];

    return withTransaction(db, async (tx) => {
      const game = await gameRepository.findById(gameId, tx);
      if (!game) {
        throw new NotFoundError('Game was not found.', { field: 'gameId', gameId });
      }
      if (game.status === 'cancelled') {
        throw new ConstraintError('A cancelled Game cannot be scored.', { field: 'gameId', gameId });
      }
      if (game.scheduleState === 'draft') {
        throw new ConstraintError('A draft Game cannot be scored; submit the schedule first.', {
          field: 'gameId',
          gameId,
        });
      }

      const resolved = await resolveTeams(game, parsed.sheets, problems, tx);
      if (problems.length > 0 || !resolved) {
        // Report in reading order: by sheet, then row (file-level ones first).
        const order = new Map(parsed.sheets.map((s, i) => [s.sheet, i]));
        problems.sort(
          (a, b) =>
            (order.get(a.sheet) ?? -1) - (order.get(b.sheet) ?? -1) ||
            (a.row ?? 0) - (b.row ?? 0),
        );
        throw new BatchValidationError(
          'The stat sheet has problems; nothing was saved.',
          { problems },
        );
      }

      // Replace this Game's Statistics with the sheet's.
      await statisticRepository.deleteByGame(gameId, tx);
      const rows = [resolved.home, resolved.away].flatMap((team) =>
        team.lines.flatMap((line) => [
          {
            playerId: line.playerId,
            gameId,
            type: 'Points' as StatisticType,
            value: line.values.q1 + line.values.q2 + line.values.q3 + line.values.q4,
          },
          ...STORED.map(({ type, key }) => ({
            playerId: line.playerId,
            gameId,
            type,
            value: line.values[key],
          })),
        ]),
      );
      const created = await statisticRepository.createMany(rows, tx);

      // Final score from each team's points; marks the Game completed.
      const corrected = game.status === 'completed';
      await scoreRepository.upsert(
        {
          gameId,
          homeScore: resolved.home.points,
          awayScore: resolved.away.points,
          completedAt: new Date(),
        },
        tx,
      );
      if (!corrected) await gameRepository.setStatus(gameId, 'completed', tx);

      return {
        gameId,
        homeScore: resolved.home.points,
        awayScore: resolved.away.points,
        homePlayers: resolved.home.lines.length,
        awayPlayers: resolved.away.lines.length,
        statisticsRecorded: created.length,
        corrected,
      };
    });
  },
};
