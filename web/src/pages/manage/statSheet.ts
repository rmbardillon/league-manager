/**
 * Printable per-team stat sheet for a game, as an Excel workbook.
 *
 * One worksheet per team (home first, then away), laid out for courtside
 * scorekeeping:
 *
 *   row 1   league + season title (navy band)
 *   row 2   TEAM NAME / GAME NO. / DATE (light blue band)
 *   row 4   column headers: player, 1st-4th quarter points, 3PT made,
 *           rebounds, assists, steals, blocks, fouls
 *   rows    one row per rostered player (sorted by jersey number), padded with
 *           blank rows for late additions
 *   last    TOTAL row with SUM formulas per column
 *
 * The upload importer finds columns by these header texts, so they must stay
 * in sync with src/services/statSheetUploadService.ts.
 *
 * Each sheet is set to print landscape on one page width. `exceljs` is loaded
 * on demand so it is not part of the main bundle.
 */
import type { Workbook, Worksheet } from 'exceljs';

export interface StatSheetPlayer {
  name: string;
  jerseyNumber: number;
}

export interface StatSheetTeam {
  name: string;
  players: StatSheetPlayer[];
}

export interface StatSheetInput {
  /** Band title, e.g. "Rose Pointe Papawis League 2026 2nd Conference". */
  title: string;
  /** Game number shown in the header; `null` leaves it blank to fill by hand. */
  gameNumber: number | null;
  /** Calendar date of the game (YYYY-MM-DD); `null` leaves it blank. */
  date: string | null;
  home: StatSheetTeam;
  away: StatSheetTeam;
}

/** Minimum player rows per sheet; extra blank rows leave room for walk-ins. */
export const MIN_PLAYER_ROWS = 16;

export const STAT_COLUMNS = [
  'PLAYER NAME',
  '1ST QTR POINTS',
  '2ND QTR POINTS',
  '3RD QTR POINTS',
  '4TH QTR POINTS',
  '3PT MADE',
  'REBOUNDS',
  'ASSISTS',
  'STEALS',
  'BLOCKS',
  'FOULS',
] as const;

const NAVY = 'FF17375E';
const HEADER_BLUE = 'FF2E75B6';
const LIGHT_BLUE = 'FFDDEBF7';
const GRID = 'FFA6A6A6';
const WHITE = 'FFFFFFFF';
const LAST_COL = STAT_COLUMNS.length; // K

const HEADER_ROW = 4;
const FIRST_PLAYER_ROW = HEADER_ROW + 1;

/** Format YYYY-MM-DD as e.g. "Jan 11, 2027" without time zone drift. */
export function formatSheetDate(day: string): string {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Excel sheet names: max 31 chars, none of []:*?/\ and unique in the book. */
export function sheetName(name: string, taken: Set<string>): string {
  const base = (name.replace(/[[\]:*?/\\]/g, ' ').trim() || 'Team').slice(0, 31);
  let candidate = base;
  for (let i = 2; taken.has(candidate.toLowerCase()); i += 1) {
    const suffix = ` (${i})`;
    candidate = base.slice(0, 31 - suffix.length) + suffix;
  }
  taken.add(candidate.toLowerCase());
  return candidate;
}

function fill(argb: string) {
  return { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } };
}

const thinBorder = {
  top: { style: 'thin' as const, color: { argb: GRID } },
  left: { style: 'thin' as const, color: { argb: GRID } },
  bottom: { style: 'thin' as const, color: { argb: GRID } },
  right: { style: 'thin' as const, color: { argb: GRID } },
};

function addTeamSheet(
  wb: Workbook,
  team: StatSheetTeam,
  input: StatSheetInput,
  taken: Set<string>,
): Worksheet {
  const ws = wb.addWorksheet(sheetName(team.name, taken), {
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9, // A4; Excel falls back gracefully for Letter printers
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
    views: [{ showGridLines: false }],
  });

  ws.columns = [
    { width: 26 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
  ];

  // Row 1: title band.
  ws.mergeCells(1, 1, 1, LAST_COL);
  const title = ws.getCell(1, 1);
  title.value = input.title;
  title.font = { bold: true, size: 18, color: { argb: WHITE } };
  title.alignment = { horizontal: 'center', vertical: 'middle' };
  title.fill = fill(NAVY);
  ws.getRow(1).height = 34;

  // Row 2: team / game number / date band.
  for (let c = 1; c <= LAST_COL; c += 1) ws.getCell(2, c).fill = fill(LIGHT_BLUE);
  ws.getRow(2).height = 24;
  const label = (col: number, text: string): void => {
    const cell = ws.getCell(2, col);
    cell.value = text;
    cell.font = { bold: true, size: 11 };
    cell.alignment = { vertical: 'middle' };
  };
  label(1, 'TEAM NAME:');
  ws.mergeCells(2, 2, 2, 5);
  const teamCell = ws.getCell(2, 2);
  teamCell.value = team.name.toUpperCase();
  teamCell.font = { bold: true, size: 12 };
  teamCell.alignment = { vertical: 'middle' };
  // GAME NO. and DATE sit at the right edge, as on the paper sheet.
  label(LAST_COL - 3, 'GAME NO.:');
  const gameNo = ws.getCell(2, LAST_COL - 2);
  gameNo.value = input.gameNumber ?? '';
  gameNo.font = { bold: true, size: 11 };
  gameNo.alignment = { horizontal: 'left', vertical: 'middle' };
  label(LAST_COL - 1, 'DATE:');
  const dateCell = ws.getCell(2, LAST_COL);
  dateCell.value = input.date ? formatSheetDate(input.date) : '';
  dateCell.font = { bold: true, size: 11 };
  dateCell.alignment = { vertical: 'middle' };

  // Row 3: spacer.
  ws.getRow(3).height = 8;

  // Row 4: column headers.
  const header = ws.getRow(HEADER_ROW);
  header.height = 40;
  STAT_COLUMNS.forEach((text, i) => {
    const cell = header.getCell(i + 1);
    cell.value = text;
    cell.font = { bold: true, size: 11, color: { argb: WHITE } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.fill = fill(HEADER_BLUE);
    cell.border = thinBorder;
  });

  // Player rows (by jersey number), padded with blank rows.
  const players = [...team.players].sort(
    (a, b) => a.jerseyNumber - b.jerseyNumber || a.name.localeCompare(b.name),
  );
  const rowCount = Math.max(MIN_PLAYER_ROWS, players.length + 2);
  for (let i = 0; i < rowCount; i += 1) {
    const row = ws.getRow(FIRST_PLAYER_ROW + i);
    row.height = 24;
    for (let c = 1; c <= LAST_COL; c += 1) {
      const cell = row.getCell(c);
      cell.border = thinBorder;
      cell.alignment = { horizontal: c === 1 ? 'left' : 'center', vertical: 'middle' };
    }
    const player = players[i];
    if (player) {
      const nameCell = row.getCell(1);
      nameCell.value = player.name;
      nameCell.font = { bold: true, size: 11 };
    }
  }

  // TOTAL row with per-column sums.
  const lastPlayerRow = FIRST_PLAYER_ROW + rowCount - 1;
  const total = ws.getRow(lastPlayerRow + 1);
  total.height = 28;
  const totalLabel = total.getCell(1);
  totalLabel.value = 'TOTAL';
  totalLabel.font = { bold: true, size: 12, color: { argb: WHITE } };
  totalLabel.alignment = { horizontal: 'center', vertical: 'middle' };
  totalLabel.fill = fill(NAVY);
  totalLabel.border = thinBorder;
  for (let c = 2; c <= LAST_COL; c += 1) {
    const cell = total.getCell(c);
    const col = ws.getColumn(c).letter;
    cell.value = { formula: `SUM(${col}${FIRST_PLAYER_ROW}:${col}${lastPlayerRow})` };
    // Show nothing while the column is empty, the sum once stats are entered.
    cell.numFmt = '0;-0;;@';
    cell.font = { bold: true, size: 12 };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.fill = fill(LIGHT_BLUE);
    cell.border = thinBorder;
  }

  ws.pageSetup.printArea = `A1:${ws.getColumn(LAST_COL).letter}${lastPlayerRow + 1}`;
  return ws;
}

/** Build the workbook (one sheet per team). Exposed for tests. */
export async function buildStatSheetWorkbook(input: StatSheetInput): Promise<Workbook> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'League Manager';
  wb.created = new Date();
  const taken = new Set<string>();
  addTeamSheet(wb, input.home, input, taken);
  addTeamSheet(wb, input.away, input, taken);
  return wb;
}

/** File name like "Stat sheet - Team A vs Team B - 2027-01-11.xlsx". */
export function statSheetFileName(input: StatSheetInput): string {
  const safe = (s: string) => s.replace(/[<>:"/\\|?*]/g, '').trim();
  const date = input.date ? ` - ${input.date.slice(0, 10)}` : '';
  return `Stat sheet - ${safe(input.home.name)} vs ${safe(input.away.name)}${date}.xlsx`;
}

/** Build the workbook and trigger a browser download. */
export async function downloadStatSheet(input: StatSheetInput): Promise<void> {
  const wb = await buildStatSheetWorkbook(input);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = statSheetFileName(input);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
