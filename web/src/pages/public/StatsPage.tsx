/**
 * Public player stats for a Season (Stats).
 *
 * Lists every player with recorded stats in the Season's completed games:
 * games played plus PTS, 3PM, REB, AST, STL and BLK, shown as per-game
 * averages (default) or season totals. Sorted by points per game by default;
 * clicking a column header sorts by that column (click again to reverse).
 * Player names link to the player's page. The season and view are kept in the
 * URL (`?season=…&view=totals`) so the page is shareable.
 */
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Anchor,
  Card,
  Group,
  SegmentedControl,
  Stack,
  Table,
  Text,
  Title,
  UnstyledButton,
} from '@mantine/core';
import {
  publicApi,
  type SeasonPlayerStatsPayload,
  type SeasonPlayerStatsRow,
  type StatisticType,
} from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';
import {
  PublicSeasonSelect,
  type PublicSeasonChangeMeta,
} from '../../components/PublicSeasonSelect.js';
import { EmptyMessage, ErrorMessage, LoadingIndicator } from '../../components/Feedback.js';
import { STAT_COLUMNS, formatStat, statValue, type StatMode } from './statFormat.js';
import { TeamLink } from '../../components/TeamLink.js';
import pageClasses from './PublicPage.module.css';
import classes from './BoxScorePage.module.css';

type SortKey = StatisticType | 'gamesPlayed' | 'name';

function sortValue(row: SeasonPlayerStatsRow, key: SortKey, mode: StatMode): number | string {
  if (key === 'name') return row.name.toLowerCase();
  if (key === 'gamesPlayed') return row.gamesPlayed;
  return statValue(row.totals, key, row.gamesPlayed, mode);
}

export function StatsPage(): JSX.Element {
  const [params, setParams] = useSearchParams();
  const seasonId = params.get('season') ?? '';
  const mode: StatMode = params.get('view') === 'totals' ? 'totals' : 'average';
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'Points', desc: true });

  const { data, loading, error } = useAsync<SeasonPlayerStatsPayload>(
    (signal) => publicApi.seasonPlayerStats(seasonId, signal),
    seasonId || null,
  );

  const update = (next: Record<string, string | null>, replace = false): void => {
    const merged = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v === null) merged.delete(k);
      else merged.set(k, v);
    }
    setParams(merged, { replace });
  };
  const setSeason = (id: string | null, meta?: PublicSeasonChangeMeta): void =>
    update({ season: id }, meta?.auto ?? false);
  const setMode = (value: string): void => update({ view: value === 'totals' ? 'totals' : null });

  const rows = useMemo(() => {
    const list = [...(data?.players ?? [])];
    list.sort((a, b) => {
      const av = sortValue(a, sort.key, mode);
      const bv = sortValue(b, sort.key, mode);
      const cmp = typeof av === 'string' ? av.localeCompare(bv as string) : av - (bv as number);
      // Ties fall back to points per game, then name, so the order is stable.
      return (
        (sort.desc ? -cmp : cmp) ||
        statValue(b.totals, 'Points', b.gamesPlayed, 'average') -
          statValue(a.totals, 'Points', a.gamesPlayed, 'average') ||
        a.name.localeCompare(b.name)
      );
    });
    return list;
  }, [data, sort, mode]);

  const header = (key: SortKey, label: string, title: string, numeric = true): JSX.Element => {
    const active = sort.key === key;
    return (
      <Table.Th
        key={key}
        className={`${classes.th} ${numeric ? classes.num : ''}`}
        aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : 'none'}
      >
        <UnstyledButton
          onClick={() =>
            setSort((s) =>
              s.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'name' },
            )
          }
          title={`Sort by ${title}`}
          className={`${classes.sortButton} ${active ? classes.sortActive : ''}`}
        >
          {label}
          {active ? (sort.desc ? ' ▼' : ' ▲') : ''}
        </UnstyledButton>
      </Table.Th>
    );
  };

  return (
    <section aria-labelledby="stats-heading">
      <Stack gap="lg">
        <Title order={2} id="stats-heading" className={pageClasses.pageTitle}>
          Player Stats
        </Title>
        <Card withBorder radius="md" padding="md">
          <Group align="flex-end" gap="md" wrap="wrap">
            <div style={{ flex: '1 1 260px', maxWidth: 420 }}>
              <PublicSeasonSelect value={seasonId || null} onChange={setSeason} id="stats-season-id" />
            </div>
            <SegmentedControl
              value={mode}
              onChange={setMode}
              aria-label="Show stats as"
              data={[
                { value: 'average', label: 'Per game' },
                { value: 'totals', label: 'Totals' },
              ]}
            />
          </Group>
        </Card>
        {!seasonId && <EmptyMessage>Select a Season to view player stats.</EmptyMessage>}
        {loading && <LoadingIndicator label="Loading player stats…" />}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {data && rows.length === 0 && (
          <EmptyMessage>
            {data.message ?? 'No player statistics have been recorded for this Season yet.'}
          </EmptyMessage>
        )}
        {data && rows.length > 0 && (
          <Card withBorder padding={0} className={classes.teamCard}>
            <Table.ScrollContainer minWidth={720} type="native">
              <Table striped={false} highlightOnHover verticalSpacing={8} className={classes.table}>
                <Table.Caption>
                  {mode === 'totals' ? 'Season totals' : 'Per-game averages'} · {data.seasonName}
                </Table.Caption>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th className={`${classes.th} ${classes.rank}`}>#</Table.Th>
                    {header('name', 'Player', 'player name', false)}
                    <Table.Th className={classes.th}>Team</Table.Th>
                    {header('gamesPlayed', 'GP', 'games played')}
                    {STAT_COLUMNS.map((c) =>
                      header(c.type, c.label, mode === 'totals' ? c.title : `${c.title} per game`),
                    )}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {rows.map((row, i) => (
                    <Table.Tr key={row.playerId}>
                      <Table.Td className={classes.rank}>{i + 1}</Table.Td>
                      <Table.Td className={classes.player}>
                        <Anchor component={Link} to={`/players/${encodeURIComponent(row.playerId)}`} inherit>
                          {row.name}
                        </Anchor>
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm" span><TeamLink teamId={row.teamId} name={row.teamName} /></Text>
                      </Table.Td>
                      <Table.Td className={classes.num}>{row.gamesPlayed}</Table.Td>
                      {STAT_COLUMNS.map((c) => (
                        <Table.Td
                          key={c.type}
                          className={`${classes.num} ${sort.key === c.type ? classes.pts : ''}`}
                        >
                          {formatStat(statValue(row.totals, c.type, row.gamesPlayed, mode), mode)}
                        </Table.Td>
                      ))}
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          </Card>
        )}
      </Stack>
    </section>
  );
}
