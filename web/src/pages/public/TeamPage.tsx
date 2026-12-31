/**
 * Public team page: the team's record, its roster with each player's season
 * stats (per game or totals), team totals, and its games (results link to box
 * scores; opponents link to their team pages).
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
import { publicApi, type TeamPagePayload } from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';
import { EmptyMessage, ErrorMessage, LoadingIndicator } from '../../components/Feedback.js';
import { TeamLink } from '../../components/TeamLink.js';
import {
  STAT_COLUMNS,
  formatDay,
  formatStat,
  perGame,
  statValue,
  type StatMode,
} from './statFormat.js';
import pageClasses from './PublicPage.module.css';
import classes from './BoxScorePage.module.css';

export function TeamPage(): JSX.Element {
  const { teamId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const mode: StatMode = params.get('view') === 'totals' ? 'totals' : 'average';
  const { data, loading, error } = useAsync<TeamPagePayload>(
    (signal) => publicApi.team(teamId, signal),
    teamId || null,
  );

  const r = data?.record;
  return (
    <section aria-labelledby="team-heading">
      <Stack gap="lg">
        <Group justify="space-between" align="flex-end">
          <Title order={2} id="team-heading" className={pageClasses.pageTitle}>
            {data?.name ?? 'Team'}
          </Title>
          <Anchor
            component={Link}
            to={data ? `/teams?season=${encodeURIComponent(data.seasonId)}` : '/teams'}
            size="sm"
            fw={700}
          >
            ← All teams
          </Anchor>
        </Group>
        {loading && <LoadingIndicator label="Loading team…" />}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {data && r && (
          <>
            <Group gap="xs">
              <Badge variant="filled" color="nba-blue" size="lg" radius="xs">
                {r.wins}–{r.losses}
              </Badge>
              <Badge variant="light" color="gray" size="lg" radius="xs">
                {data.seasonName}
              </Badge>
              {r.gamesPlayed > 0 && (
                <Badge variant="light" color="gray" size="lg" radius="xs">
                  {perGame(r.pointsFor, r.gamesPlayed).toFixed(1)} PPG ·{' '}
                  {perGame(r.pointsAgainst, r.gamesPlayed).toFixed(1)} OPP
                </Badge>
              )}
            </Group>

            <Card withBorder padding={0} className={classes.teamCard}>
              <Group justify="space-between" px="md" pt="md" pb="xs" wrap="wrap" gap="sm">
                <Title order={3} className={classes.sectionTitle}>
                  Players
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
              {data.players.length === 0 ? (
                <Text px="md" pb="md" c="dimmed">No players on the roster.</Text>
              ) : (
                <Table.ScrollContainer minWidth={620} type="native">
                  <Table striped={false} highlightOnHover verticalSpacing={8} className={classes.table}>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th className={classes.th}>Player</Table.Th>
                        <Table.Th className={`${classes.th} ${classes.num}`} title="Games played">GP</Table.Th>
                        {STAT_COLUMNS.map((c) => (
                          <Table.Th key={c.type} className={`${classes.th} ${classes.num}`} title={c.title}>
                            {c.label}
                          </Table.Th>
                        ))}
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {data.players.map((p) => (
                        <Table.Tr key={p.playerId}>
                          <Table.Td className={classes.player}>
                            <span className={classes.jersey}>#{p.jerseyNumber}</span>
                            <Anchor component={Link} to={`/players/${encodeURIComponent(p.playerId)}`} inherit>
                              {p.name}
                            </Anchor>
                          </Table.Td>
                          <Table.Td className={classes.num}>{p.gamesPlayed}</Table.Td>
                          {p.gamesPlayed === 0 ? (
                            <Table.Td colSpan={STAT_COLUMNS.length} className={classes.dnp}>
                              No games played
                            </Table.Td>
                          ) : (
                            STAT_COLUMNS.map((c) => (
                              <Table.Td
                                key={c.type}
                                className={`${classes.num} ${c.type === 'Points' ? classes.pts : ''}`}
                              >
                                {formatStat(statValue(p.totals, c.type, p.gamesPlayed, mode), mode)}
                              </Table.Td>
                            ))
                          )}
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                    {r.gamesPlayed > 0 && (
                      <Table.Tfoot>
                        <Table.Tr className={classes.totals}>
                          <Table.Td>{mode === 'totals' ? 'Team totals' : 'Team per game'}</Table.Td>
                          <Table.Td className={classes.num}>{r.gamesPlayed}</Table.Td>
                          {STAT_COLUMNS.map((c) => (
                            <Table.Td key={c.type} className={classes.num}>
                              {formatStat(statValue(data.totals, c.type, r.gamesPlayed, mode), mode)}
                            </Table.Td>
                          ))}
                        </Table.Tr>
                      </Table.Tfoot>
                    )}
                  </Table>
                </Table.ScrollContainer>
              )}
            </Card>

            <Card withBorder padding={0} className={classes.teamCard}>
              <Title order={3} className={`${classes.sectionTitle} ${classes.cardTitle}`}>
                Games
              </Title>
              {data.games.length === 0 ? (
                <EmptyMessage>No games scheduled yet.</EmptyMessage>
              ) : (
                <Table.ScrollContainer minWidth={520} type="native">
                  <Table striped={false} highlightOnHover verticalSpacing={8} className={classes.table}>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th className={classes.th}>Date</Table.Th>
                        <Table.Th className={classes.th}>Opponent</Table.Th>
                        <Table.Th className={classes.th}>Result</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {data.games.map((g) => {
                        const done = g.status === 'completed' && g.teamScore !== null && g.opponentScore !== null;
                        const won = done && g.teamScore! > g.opponentScore!;
                        const lost = done && g.teamScore! < g.opponentScore!;
                        return (
                          <Table.Tr key={g.gameId}>
                            <Table.Td>{formatDay(g.date)}</Table.Td>
                            <Table.Td>
                              <Text span c="dimmed" size="sm">{g.home ? 'vs' : '@'}</Text>{' '}
                              <TeamLink teamId={g.opponentId} name={g.opponentName} />
                            </Table.Td>
                            <Table.Td>
                              {done ? (
                                <Anchor
                                  component={Link}
                                  to={`/results/${encodeURIComponent(g.gameId)}`}
                                  size="sm"
                                  fw={700}
                                  c={won ? 'green.8' : lost ? 'nba-red.7' : undefined}
                                  title="Box score"
                                >
                                  {won ? 'W' : lost ? 'L' : 'T'} {g.teamScore}–{g.opponentScore}
                                </Anchor>
                              ) : (
                                <Text size="sm" c="dimmed">
                                  {[g.startTime ?? 'Time TBD', g.venue ?? 'Venue TBD'].join(' · ')}
                                </Text>
                              )}
                            </Table.Td>
                          </Table.Tr>
                        );
                      })}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              )}
            </Card>
          </>
        )}
      </Stack>
    </section>
  );
}
