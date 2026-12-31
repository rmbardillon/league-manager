/**
 * Public schedule view (Req 10.1, 10.6).
 *
 * Lists a Season's scheduled Games — ordered by date then start time by the
 * backend — with each entry's date, start time, Venue, and both Teams. No
 * sign-in is required (Req 10.6). The Season is chosen via the `season` URL
 * query parameter so the view is deep-linkable.
 *
 * An empty schedule renders the backend's informational message (Req 10.2)
 * rather than an error.
 */
import { useSearchParams } from 'react-router-dom';
import { Card, Group, Stack, Table, Text, Title } from '@mantine/core';
import { publicApi, type SchedulePayload } from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';
import {
  PublicSeasonSelect,
  type PublicSeasonChangeMeta,
} from '../../components/PublicSeasonSelect.js';
import { EmptyMessage, ErrorMessage, LoadingIndicator } from '../../components/Feedback.js';
import { TeamLink } from '../../components/TeamLink.js';
import pageClasses from './PublicPage.module.css';

export function SchedulePage(): JSX.Element {
  const [params, setParams] = useSearchParams();
  const seasonId = params.get('season') ?? '';

  const { data, loading, error } = useAsync<SchedulePayload>(
    (signal) => publicApi.schedule(seasonId, signal),
    seasonId || null,
  );

  // The default Season is applied with replace, so Back doesn't land on the
  // empty page and get redirected again.
  const setSeason = (id: string | null, meta?: PublicSeasonChangeMeta): void => {
    setParams(id ? { season: id } : {}, { replace: meta?.auto ?? false });
  };

  return (
    <section aria-labelledby="schedule-heading">
      <Stack gap="lg">
        <Title order={2} id="schedule-heading" className={pageClasses.pageTitle}>
          Schedule
        </Title>
        <Card withBorder radius="md" padding="md" maw={420}>
          <PublicSeasonSelect value={seasonId || null} onChange={setSeason} id="schedule-season-id" />
        </Card>

        {!seasonId && <EmptyMessage>Select a Season to view its schedule.</EmptyMessage>}
        {loading && <LoadingIndicator label="Loading schedule…" />}
        {error && <ErrorMessage>{error}</ErrorMessage>}

        {data && data.games.length === 0 && (
          <EmptyMessage>{data.message ?? 'No Games are scheduled for this Season.'}</EmptyMessage>
        )}

        {data && data.games.length > 0 && (
          // Phones: one stacked card per game, matchup first.
          <Stack gap="xs" hiddenFrom="sm" aria-label="Scheduled games">
            {data.games.map((game) => (
              <Card key={game.gameId} withBorder padding="sm" className={pageClasses.gameCard}>
                <Text size="xs" c="dimmed" fw={700} tt="uppercase">
                  {[game.date, game.startTime ?? 'Time TBD', game.venue ?? 'Venue TBD'].join(' · ')}
                </Text>
                <Group justify="space-between" wrap="nowrap" mt={4}>
                  <Text fw={700}><TeamLink teamId={game.homeTeamId} name={game.homeTeamName} /></Text>
                  <Text size="xs" c="dimmed">vs</Text>
                  <Text fw={700} ta="right"><TeamLink teamId={game.awayTeamId} name={game.awayTeamName} /></Text>
                </Group>
              </Card>
            ))}
          </Stack>
        )}
        {data && data.games.length > 0 && (
          <Card withBorder radius="md" padding={0} className={pageClasses.tableCard} visibleFrom="sm">
            <Table.ScrollContainer minWidth={640}>
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Date</Table.Th>
                    <Table.Th>Start time</Table.Th>
                    <Table.Th>Venue</Table.Th>
                    <Table.Th>Home</Table.Th>
                    <Table.Th>Away</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {data.games.map((game) => (
                    <Table.Tr key={game.gameId}>
                      <Table.Td>{game.date}</Table.Td>
                      <Table.Td>{game.startTime ?? 'TBD'}</Table.Td>
                      <Table.Td>{game.venue ?? 'TBD'}</Table.Td>
                      <Table.Td><TeamLink teamId={game.homeTeamId} name={game.homeTeamName} /></Table.Td>
                      <Table.Td><TeamLink teamId={game.awayTeamId} name={game.awayTeamName} /></Table.Td>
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
