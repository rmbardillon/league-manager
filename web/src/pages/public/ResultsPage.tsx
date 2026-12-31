/**
 * Public results view (Req 10.3, 10.6).
 *
 * Lists a Season's completed Games with both Teams' final Scores and the date
 * each Game was completed, linking each Game to its box score. No sign-in is
 * required (Req 10.6). An empty result
 * set renders the informational message rather than an error.
 */
import { Link, useSearchParams } from 'react-router-dom';
import { Anchor, Card, Group, Stack, Table, Text, Title } from '@mantine/core';
import { publicApi, type ResultsPayload } from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';
import {
  PublicSeasonSelect,
  type PublicSeasonChangeMeta,
} from '../../components/PublicSeasonSelect.js';
import { EmptyMessage, ErrorMessage, LoadingIndicator } from '../../components/Feedback.js';
import { TeamLink } from '../../components/TeamLink.js';
import pageClasses from './PublicPage.module.css';

/** Format an ISO timestamp as a local calendar date for display. */
function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString();
}

export function ResultsPage(): JSX.Element {
  const [params, setParams] = useSearchParams();
  const seasonId = params.get('season') ?? '';

  const { data, loading, error } = useAsync<ResultsPayload>(
    (signal) => publicApi.results(seasonId, signal),
    seasonId || null,
  );

  // The default Season is applied with replace, so Back doesn't land on the
  // empty page and get redirected again.
  const setSeason = (id: string | null, meta?: PublicSeasonChangeMeta): void => {
    setParams(id ? { season: id } : {}, { replace: meta?.auto ?? false });
  };

  return (
    <section aria-labelledby="results-heading">
      <Stack gap="lg">
        <Title order={2} id="results-heading" className={pageClasses.pageTitle}>
          Results
        </Title>
        <Card withBorder radius="md" padding="md" maw={420}>
          <PublicSeasonSelect value={seasonId || null} onChange={setSeason} id="results-season-id" />
        </Card>

        {!seasonId && <EmptyMessage>Select a Season to view its results.</EmptyMessage>}
        {loading && <LoadingIndicator label="Loading results…" />}
        {error && <ErrorMessage>{error}</ErrorMessage>}

        {data && data.games.length === 0 && (
          <EmptyMessage>
            {data.message ?? 'No completed Games are available for this Season yet.'}
          </EmptyMessage>
        )}

        {data && data.games.length > 0 && (
          // Phones: one tappable card per game linking to its box score.
          <Stack gap="xs" hiddenFrom="sm" aria-label="Completed games">
            {data.games.map((game) => {
              const homeWon = game.homeScore > game.awayScore;
              const awayWon = game.awayScore > game.homeScore;
              return (
                <Card
                  key={game.gameId}
                  component={Link}
                  to={`/results/${encodeURIComponent(game.gameId)}`}
                  withBorder
                  padding="sm"
                  className={pageClasses.gameCard}
                  aria-label={`Box score: ${game.homeTeamName} ${game.homeScore}, ${game.awayTeamName} ${game.awayScore}`}
                >
                  <Group justify="space-between">
                    <Text size="xs" c="dimmed" fw={700} tt="uppercase">
                      Final · {formatDate(game.completedAt)}
                    </Text>
                    <Text size="xs" fw={700} c="nba-blue">Box score ›</Text>
                  </Group>
                  <Group justify="space-between" wrap="nowrap" mt={6}>
                    <Text fw={homeWon ? 700 : 500} c={homeWon ? undefined : 'dimmed'}>
                      {game.homeTeamName || game.homeTeamId}
                    </Text>
                    <Text fw={700} fz="lg" c={homeWon ? undefined : 'dimmed'}>{game.homeScore}</Text>
                  </Group>
                  <Group justify="space-between" wrap="nowrap">
                    <Text fw={awayWon ? 700 : 500} c={awayWon ? undefined : 'dimmed'}>
                      {game.awayTeamName || game.awayTeamId}
                    </Text>
                    <Text fw={700} fz="lg" c={awayWon ? undefined : 'dimmed'}>{game.awayScore}</Text>
                  </Group>
                </Card>
              );
            })}
          </Stack>
        )}
        {data && data.games.length > 0 && (
          <Card withBorder radius="md" padding={0} className={pageClasses.tableCard} visibleFrom="sm">
            <Table.ScrollContainer minWidth={640}>
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Home</Table.Th>
                    <Table.Th>Score</Table.Th>
                    <Table.Th>Away</Table.Th>
                    <Table.Th>Score</Table.Th>
                    <Table.Th>Completed</Table.Th>
                    <Table.Th>Stats</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {data.games.map((game) => (
                    <Table.Tr key={game.gameId}>
                      <Table.Td><TeamLink teamId={game.homeTeamId} name={game.homeTeamName} /></Table.Td>
                      <Table.Td fw={700}>{game.homeScore}</Table.Td>
                      <Table.Td><TeamLink teamId={game.awayTeamId} name={game.awayTeamName} /></Table.Td>
                      <Table.Td fw={700}>{game.awayScore}</Table.Td>
                      <Table.Td>{formatDate(game.completedAt)}</Table.Td>
                      <Table.Td>
                        <Anchor
                          component={Link}
                          to={`/results/${encodeURIComponent(game.gameId)}`}
                          size="sm"
                          fw={700}
                          aria-label={`Box score: ${game.homeTeamName} vs ${game.awayTeamName}`}
                        >
                          Box score
                        </Anchor>
                      </Table.Td>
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
