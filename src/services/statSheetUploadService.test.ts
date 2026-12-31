import { describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';

vi.mock('../db/client.js', () => ({ db: {}, sql: {} }));

import { parseStatSheet } from './statSheetUploadService.js';

const HEADER = [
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
];

/** Build a workbook buffer laid out like the downloaded stat sheet. */
function book(sheets: { name: string; team: string; header?: string[]; rows: unknown[][] }[]): Buffer {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const aoa: unknown[][] = [
      ['League Season'],
      ['TEAM NAME:', s.team.toUpperCase(), null, null, null, null, null, 'GAME NO.:', 1, 'DATE:', 'Jan 5, 2027'],
      [],
      s.header ?? HEADER,
      ...s.rows,
      ['TOTAL', 99, 99, 99, 99, 99, 99, 99, 99, 99, 99],
      ['Ignored after TOTAL', 5],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), s.name);
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

describe('parseStatSheet', () => {
  it('reads player lines, treating blanks as 0 and skipping DNP and empty rows', () => {
    const { sheets, problems } = parseStatSheet(
      book([
        {
          name: 'Team A',
          team: 'Team A',
          rows: [
            ['Ann', 2, 4, null, 6, 1, 5, 3, null, 1, 4],
            ['Bob', null, null, null, null, null, null, null, null, null, 3], // fouls only = DNP
            [null, null, null, null, null, null, null, null, null, null, null],
            ['Cy', '7', 0, 0, 0, 0, 0, 0, 0, 0, 0],
          ],
        },
      ]),
    );
    expect(problems).toEqual([]);
    expect(sheets).toHaveLength(1);
    expect(sheets[0]!.teamName).toBe('TEAM A');
    expect(sheets[0]!.lines.map((l) => l.name)).toEqual(['Ann', 'Cy']);
    expect(sheets[0]!.lines[0]!.values).toEqual({
      q1: 2, q2: 4, q3: 0, q4: 6, threes: 1, rebounds: 5, assists: 3, steals: 0, blocks: 1,
    });
    expect(sheets[0]!.lines[1]!.values.q1).toBe(7);
  });

  it('finds columns by header text, regardless of order', () => {
    const header = ['PLAYER NAME', 'REBOUNDS', '1ST QTR POINTS', '2ND QTR POINTS', '3RD QTR POINTS', '4TH QTR POINTS', '3PT MADE', 'ASSISTS', 'STEALS', 'BLOCKS'];
    const { sheets, problems } = parseStatSheet(
      book([{ name: 'T', team: 'T', header, rows: [['Ann', 9, 1, 1, 1, 1, 0, 0, 0, 0]] }]),
    );
    expect(problems).toEqual([]);
    expect(sheets[0]!.lines[0]!.values.rebounds).toBe(9);
    expect(sheets[0]!.lines[0]!.values.q1).toBe(1);
  });

  it('reports every bad value with its Excel row number', () => {
    const { problems } = parseStatSheet(
      book([
        {
          name: 'T',
          team: 'T',
          rows: [
            ['Ann', -1, 0, 0, 0, 0, 0, 0, 0, 0],
            ['Bob', 1.5, 'x', 0, 0, 0, 0, 0, 0, 0],
            [null, 3, null, null, null, null, null, null, null, null],
            ['Cy', 2, 0, 0, 0, 1, 0, 0, 0, 0],
          ],
        },
      ]),
    );
    expect(problems.map((p) => [p.row, p.message.split(' must')[0]])).toEqual([
      [5, '1ST QTR POINTS'],
      [6, '1ST QTR POINTS'],
      [6, '2ND QTR POINTS'],
      [7, 'Row has stats but no player name.'],
      [8, '1 three-pointers made is more than the 2 points scored allow.'],
    ]);
  });

  it('rejects a sheet without the 3PT MADE column (old template)', () => {
    const header = HEADER.filter((h) => h !== '3PT MADE');
    const { sheets, problems } = parseStatSheet(book([{ name: 'T', team: 'T', header, rows: [] }]));
    expect(sheets).toEqual([]);
    expect(problems[0]!.message).toMatch(/Missing column\(s\): 3PT MADE/);
  });

  it('rejects a file that is not a workbook', () => {
    const { problems } = parseStatSheet(Buffer.from('not an excel file'));
    expect(problems).toHaveLength(1);
  });
});
