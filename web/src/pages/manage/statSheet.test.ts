import { describe, expect, it } from 'vitest';
import {
  MIN_PLAYER_ROWS,
  STAT_COLUMNS,
  buildStatSheetWorkbook,
  formatSheetDate,
  sheetName,
  statSheetFileName,
  type StatSheetInput,
} from './statSheet.js';

const input: StatSheetInput = {
  title: 'Rose Pointe Papawis League 2026 2nd Conference',
  gameNumber: 3,
  date: '2027-01-11',
  home: {
    name: 'Team Jayjay',
    players: [
      { name: 'Uno Lualhati', jerseyNumber: 2 },
      { name: 'Jayjay SanJuan', jerseyNumber: 1 },
    ],
  },
  away: { name: 'Team Erdz', players: [{ name: 'Erdz', jerseyNumber: 9 }] },
};

describe('stat sheet workbook', () => {
  it('has one sheet per team, home first', async () => {
    const wb = await buildStatSheetWorkbook(input);
    expect(wb.worksheets.map((ws) => ws.name)).toEqual(['Team Jayjay', 'Team Erdz']);
  });

  it('fills the header band, column headers and players by jersey number', async () => {
    const ws = (await buildStatSheetWorkbook(input)).worksheets[0]!;
    expect(ws.getCell('A1').value).toBe(input.title);
    expect(ws.getCell('A2').value).toBe('TEAM NAME:');
    expect(ws.getCell('B2').value).toBe('TEAM JAYJAY');
    expect(ws.getCell('H2').value).toBe('GAME NO.:');
    expect(ws.getCell('I2').value).toBe(3);
    expect(ws.getCell('J2').value).toBe('DATE:');
    expect(ws.getCell('K2').value).toBe('Jan 11, 2027');
    expect(STAT_COLUMNS.map((_, i) => ws.getRow(4).getCell(i + 1).value)).toEqual([...STAT_COLUMNS]);
    expect(ws.getCell('A5').value).toBe('Jayjay SanJuan');
    expect(ws.getCell('A6').value).toBe('Uno Lualhati');
    expect(ws.getCell('A7').value).toBeNull();
  });

  it('pads to the minimum rows and sums each stat column in the TOTAL row', async () => {
    const ws = (await buildStatSheetWorkbook(input)).worksheets[0]!;
    const totalRow = 5 + MIN_PLAYER_ROWS;
    expect(ws.getCell(`A${totalRow}`).value).toBe('TOTAL');
    expect(ws.getCell(`B${totalRow}`).value).toEqual({ formula: `SUM(B5:B${totalRow - 1})` });
    expect(ws.getCell(`K${totalRow}`).value).toEqual({ formula: `SUM(K5:K${totalRow - 1})` });
    expect(ws.pageSetup.orientation).toBe('landscape');
    expect(ws.pageSetup.printArea).toBe(`A1:K${totalRow}`);
  });

  it('grows beyond the minimum for large rosters, keeping two spare rows', async () => {
    const players = Array.from({ length: 20 }, (_, i) => ({ name: `P${i}`, jerseyNumber: i }));
    const ws = (await buildStatSheetWorkbook({ ...input, home: { name: 'Big', players } })).worksheets[0]!;
    expect(ws.getCell(`A${5 + 22}`).value).toBe('TOTAL');
  });

  it('leaves game number and date blank when unknown', async () => {
    const ws = (await buildStatSheetWorkbook({ ...input, gameNumber: null, date: null })).worksheets[0]!;
    expect(ws.getCell('I2').value).toBe('');
    expect(ws.getCell('K2').value).toBe('');
  });

  it('writes a valid xlsx buffer', async () => {
    const buf = await (await buildStatSheetWorkbook(input)).xlsx.writeBuffer();
    expect(buf.byteLength).toBeGreaterThan(1000);
  });
});

describe('helpers', () => {
  it('sanitizes and de-duplicates sheet names', () => {
    const taken = new Set<string>();
    expect(sheetName('A/B: Team?', taken)).toBe('A B  Team');
    expect(sheetName('a b  team', taken)).toBe('a b  team (2)');
    expect(sheetName('x'.repeat(40), taken)).toHaveLength(31);
  });

  it('formats dates and file names', () => {
    expect(formatSheetDate('2027-01-11')).toBe('Jan 11, 2027');
    expect(statSheetFileName(input)).toBe('Stat sheet - Team Jayjay vs Team Erdz - 2027-01-11.xlsx');
  });
});
