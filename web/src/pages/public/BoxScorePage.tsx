/**
 * Public box score of a completed game (Results > game).
 *
 * Modeled on NBA.com's box score: a final-score header, then one table per
 * team listing each rostered player's line (PTS, 3PM, REB, AST, STL, BLK),
 * players who did not play shown as "DNP", and a TOTALS row. No sign-in is
 * required.
 */
import { Link, useParams } from 'react-router-dom';
import { Anchor, Card, Group, Stack, Table, Text, Title } from '@mantine/core';
import {
  publicApi,
  type BoxScorePayload,
  type BoxScoreTeam,
  type StatisticType,
} from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';
import { ErrorMessage, LoadingIndicator } from '../../components/Feedback.js';
import { TeamLink } from '../../components/TeamLink.js';
import classes from './BoxScorePage.module.css';

const COLUMNS: { type: StatisticType; label: string; title: string }[] = [
  { type: 'Points', label: 'PTS', title: 'Points' },
  { type: 'Three_Pointers_Made', label: '3PM', title: '3-pointers made' },
  { type: 'Rebounds', label: 'REB', title: 'Rebounds' },
  { type: 'Assists', label: 'AST', title: 'Assists' },
  { type: 'Steals', label: 'STL', title: 'Steals' },
  { type: 'Blocks', label: 'BLK', title: 'Blocks' },
];

/** Format YYYY-MM-DD for display without time zone drift. */
function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function TeamTable({ team }: { team: BoxScoreTeam }): JSX.Element {
  const headingId = `box-${team.teamId}`;
  return (
    <Card withBorder padding={0} className={classes.teamCard}>
      <Title order={3} id={headingId} className={classes.teamName}>
        <TeamLink teamId={team.teamId} name={team.teamName} />
      </Title>
      {/* Native scrolling: no reserved scrollbar strip under the totals row. */}
      <Table.ScrollContainer minWidth={560} type="native">
        <Table
          aria-labelledby={headingId}
          striped={false}
          highlightOnHover
          verticalSpacing={8}
          className={classes.table}
        >
          <Table.Thead>
            <Table.Tr>
              <Table.Th className={classes.th}>Player</Table.Th>
              {COLUMNS.map((c) => (
                <Table.Th key={c.type} className={`${classes.th} ${classes.num}`} title={c.title}>
                  {c.label}
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {team.players.length === 0 ? (
              <Table.Tr>
                <Table.Td colSpan={COLUMNS.length + 1}>
                  <Text size="sm" c="dimmed">No players on the roster.</Text>
                </Table.Td>
              </Table.Tr>
            ) : null}
            {team.players.map((p) => (
              <Table.Tr key={p.playerId}>
                <Table.Td className={classes.player}>
                  <span className={classes.jersey}>#{p.jerseyNumber}</span>
                  <Anchor component={Link} to={`/players/${encodeURIComponent(p.playerId)}`} inherit>
                    {p.name}
                  </Anchor>
                </Table.Td>
                {p.played ? (
                  COLUMNS.map((c) => (
                    <Table.Td
                      key={c.type}
                      className={`${classes.num} ${c.type === 'Points' ? classes.pts : ''}`}
                    >
                      {p.stats[c.type]}
                    </Table.Td>
                  ))
                ) : (
                  <Table.Td colSpan={COLUMNS.length} className={classes.dnp}>
                    DNP
                  </Table.Td>
                )}
              </Table.Tr>
            ))}
          </Table.Tbody>
          <Table.Tfoot>
            <Table.Tr className={classes.totals}>
              <Table.Td>Totals</Table.Td>
              {COLUMNS.map((c) => (
                <Table.Td key={c.type} className={classes.num}>
                  {team.totals[c.type]}
                </Table.Td>
              ))}
            </Table.Tr>
          </Table.Tfoot>
        </Table>
      </Table.ScrollContainer>
    </Card>
  );
}

function ScoreHeader({ data }: { data: BoxScorePayload }): JSX.Element {
  const homeWon = data.home.score > data.away.score;
  const awayWon = data.away.score > data.home.score;
  const meta = [formatDay(data.date), data.startTime, data.venue, data.seasonName]
    .filter(Boolean)
    .join(' · ');
  return (
    <Card withBorder padding="lg" className={classes.header}>
      <Stack gap={6} align="center">
        <Text className={classes.final}>Final</Text>
        <Group gap="xl" justify="center" wrap="nowrap" className={classes.scoreline}>
          <Stack gap={0} align="flex-end" className={classes.side}>
            <Text className={classes.headerTeam}><TeamLink teamId={data.home.teamId} name={data.home.teamName} /></Text>
            <Text size="xs" c="dimmed">Home</Text>
          </Stack>
          <Text className={`${classes.score} ${homeWon ? '' : classes.loser}`}>{data.home.score}</Text>
          <Text className={classes.dash}>–</Text>
          <Text className={`${classes.score} ${awayWon ? '' : classes.loser}`}>{data.away.score}</Text>
          <Stack gap={0} align="flex-start" className={classes.side}>
            <Text className={classes.headerTeam}><TeamLink teamId={data.away.teamId} name={data.away.teamName} /></Text>
            <Text size="xs" c="dimmed">Away</Text>
          </Stack>
        </Group>
        <Text size="sm" c="dimmed">{meta}</Text>
      </Stack>
    </Card>
  );
}

export function BoxScorePage(): JSX.Element {
  const { gameId = '' } = useParams();
  const { data, loading, error } = useAsync<BoxScorePayload>(
    (signal) => publicApi.boxScore(gameId, signal),
    gameId || null,
  );

  return (
    <section aria-labelledby="boxscore-heading">
      <Stack gap="lg">
        <Group justify="space-between" align="flex-end">
          <Title order={2} id="boxscore-heading" className={classes.pageTitle}>
            Box Score
          </Title>
          <Anchor
            component={Link}
            to={data ? `/results?season=${encodeURIComponent(data.seasonId)}` : '/results'}
            size="sm"
            fw={700}
          >
            ← All results
          </Anchor>
        </Group>
        {loading && <LoadingIndicator label="Loading box score…" />}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {data && (
          <>
            <ScoreHeader data={data} />
            <TeamTable team={data.home} />
            <TeamTable team={data.away} />
          </>
        )}
      </Stack>
    </section>
  );
}
