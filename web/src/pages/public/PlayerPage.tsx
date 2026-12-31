/**
 * Public player page: a player's stats across all their games.
 *
 * Shows the player's teams, a per-season summary (games played plus per-game
 * averages or totals, with a career row), and a game log of every completed
 * game they played, newest first, each linking to its box score.
 */
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Anchor,
  Badge,
  Card,
  Group,
  SegmentedControl,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { publicApi, type BoxScoreLine, type PlayerProfilePayload } from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';
import { EmptyMessage, ErrorMessage, LoadingIndicator } from '../../components/Feedback.js';
import { STAT_COLUMNS, formatDay, formatStat, statValue, type StatMode } from './statFormat.js';
import pageClasses from './PublicPage.module.css';
import { TeamLink } from '../../components/TeamLink.js';
import classes from './BoxScorePage.module.css';

function StatCells({ totals, games, mode }: { totals: BoxScoreLine; games: number; mode: StatMode }): JSX.Element {
  return (
    <>
      {STAT_COLUMNS.map((c) => (
        <Table.Td key={c.type} className={`${classes.num} ${c.type === 'Points' ? classes.pts : ''}`}>
          {formatStat(statValue(totals, c.type, games, mode), mode)}
        </Table.Td>
      ))}
    </>
  );
}

function StatHeaders(): JSX.Element {
  return (
    <>
      {STAT_COLUMNS.map((c) => (
        <Table.Th key={c.type} className={`${classes.th} ${classes.num}`} title={c.title}>
          {c.label}
        </Table.Th>
      ))}
    </>
  );
}

export function PlayerPage(): JSX.Element {
  const { playerId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const mode: StatMode = params.get('view') === 'totals' ? 'totals' : 'average';
  const { data, loading, error } = useAsync<PlayerProfilePayload>(
    (signal) => publicApi.player(playerId, signal),
    playerId || null,
  );

  const multiSeason = (data?.seasons.length ?? 0) > 1;

  return (
    <section aria-labelledby="player-heading">
      <Stack gap="lg">
        <Group justify="space-between" align="flex-end">
          <Title order={2} id="player-heading" className={pageClasses.pageTitle}>
            {data?.name ?? 'Player'}
          </Title>
          <Anchor component={Link} to="/stats" size="sm" fw={700}>
            ← All player stats
          </Anchor>
        </Group>
        {loading && <LoadingIndicator label="Loading player…" />}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {data && (
          <>
            {data.teams.length > 0 && (
              <Group gap="xs">
                {data.teams.map((t) => (
                  <Badge key={`${t.teamId}`} variant="light" color="nba-blue" size="lg" radius="xs">
                    #{t.jerseyNumber} · <TeamLink teamId={t.teamId} name={t.teamName} /> · {t.seasonName}
                  </Badge>
                ))}
              </Group>
            )}

            {data.games.length === 0 ? (
              <EmptyMessage>No games with recorded stats yet.</EmptyMessage>
            ) : (
              <>
                <Card withBorder padding={0} className={classes.teamCard}>
                  <Group justify="space-between" px="md" pt="md" pb="xs" wrap="wrap" gap="sm">
                    <Title order={3} className={classes.sectionTitle}>
                      Season summary
                    </Title>
                    <SegmentedControl
                      size="xs"
                      value={mode}
                      onChange={(v) => setParams(v === 'totals' ? { view: 'totals' } : {}, { replace: true })}
                      aria-label="Show stats as"
                      data={[
                        { value: 'average', label: 'Per game' },
                        { value: 'totals', label: 'Totals' },
                      ]}
                    />
                  </Group>
                  <Table.ScrollContainer minWidth={620} type="native">
                    <Table striped={false} verticalSpacing={8} className={classes.table}>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th className={classes.th}>Season</Table.Th>
                          <Table.Th className={classes.th}>Team</Table.Th>
                          <Table.Th className={`${classes.th} ${classes.num}`} title="Games played">GP</Table.Th>
                          <StatHeaders />
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {data.seasons.map((s) => (
                          <Table.Tr key={s.seasonId}>
                            <Table.Td>{s.seasonName}</Table.Td>
                            <Table.Td><TeamLink teamId={s.teamId} name={s.teamName} /></Table.Td>
                            <Table.Td className={classes.num}>{s.gamesPlayed}</Table.Td>
                            <StatCells totals={s.totals} games={s.gamesPlayed} mode={mode} />
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                      {multiSeason && (
                        <Table.Tfoot>
                          <Table.Tr className={classes.totals}>
                            <Table.Td colSpan={2}>Career</Table.Td>
                            <Table.Td className={classes.num}>{data.careerGamesPlayed}</Table.Td>
                            <StatCells totals={data.careerTotals} games={data.careerGamesPlayed} mode={mode} />
                          </Table.Tr>
                        </Table.Tfoot>
                      )}
                    </Table>
                  </Table.ScrollContainer>
                </Card>

                <Card withBorder padding={0} className={classes.teamCard}>
                  <Title order={3} className={`${classes.sectionTitle} ${classes.cardTitle}`}>
                    Game log
                  </Title>
                  <Table.ScrollContainer minWidth={720} type="native">
                    <Table striped={false} highlightOnHover verticalSpacing={8} className={classes.table}>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th className={classes.th}>Date</Table.Th>
                          <Table.Th className={classes.th}>Matchup</Table.Th>
                          <Table.Th className={classes.th}>Result</Table.Th>
                          <StatHeaders />
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {data.games.map((g) => {
                          const won =
                            g.teamScore !== null && g.opponentScore !== null && g.teamScore > g.opponentScore;
                          const lost =
                            g.teamScore !== null && g.opponentScore !== null && g.teamScore < g.opponentScore;
                          return (
                            <Table.Tr key={g.gameId}>
                              <Table.Td>
                                {formatDay(g.date)}
                                {multiSeason && (
                                  <Text size="xs" c="dimmed">{g.seasonName}</Text>
                                )}
                              </Table.Td>
                              <Table.Td>
                                <TeamLink teamId={g.teamId} name={g.teamName} />{' '}
                                <Text span c="dimmed" size="sm">{g.home === false ? '@' : 'vs'}</Text>{' '}
                                <TeamLink teamId={g.opponentId} name={g.opponentName} />
                              </Table.Td>
                              <Table.Td>
                                <Anchor
                                  component={Link}
                                  to={`/results/${encodeURIComponent(g.gameId)}`}
                                  size="sm"
                                  fw={700}
                                  c={won ? 'green.8' : lost ? 'nba-red.7' : undefined}
                                  title="Box score"
                                >
                                  {won ? 'W' : lost ? 'L' : 'T'} {g.teamScore ?? '–'}–{g.opponentScore ?? '–'}
                                </Anchor>
                              </Table.Td>
                              <StatCells totals={g.stats} games={1} mode="totals" />
                            </Table.Tr>
                          );
                        })}
                      </Table.Tbody>
                    </Table>
                  </Table.ScrollContainer>
                </Card>
              </>
            )}
          </>
        )}
      </Stack>
    </section>
  );
}
