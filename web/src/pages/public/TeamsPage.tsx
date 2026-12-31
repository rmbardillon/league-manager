/**
 * Public Teams tab: the selected Season's teams with their record. Each team
 * name opens the team page (roster with stats and games).
 */
import { useSearchParams } from 'react-router-dom';
import { Card, Stack, Table, Title } from '@mantine/core';
import { publicApi, type SeasonTeamsPayload } from '../../api/index.js';
import { useAsync } from '../../hooks/useAsync.js';
import {
  PublicSeasonSelect,
  type PublicSeasonChangeMeta,
} from '../../components/PublicSeasonSelect.js';
import { EmptyMessage, ErrorMessage, LoadingIndicator } from '../../components/Feedback.js';
import { TeamLink } from '../../components/TeamLink.js';
import { perGame } from './statFormat.js';
import pageClasses from './PublicPage.module.css';
import classes from './BoxScorePage.module.css';

export function TeamsPage(): JSX.Element {
  const [params, setParams] = useSearchParams();
  const seasonId = params.get('season') ?? '';
  const { data, loading, error } = useAsync<SeasonTeamsPayload>(
    (signal) => publicApi.seasonTeams(seasonId, signal),
    seasonId || null,
  );
  const setSeason = (id: string | null, meta?: PublicSeasonChangeMeta): void => {
    setParams(id ? { season: id } : {}, { replace: meta?.auto ?? false });
  };

  return (
    <section aria-labelledby="teams-heading">
      <Stack gap="lg">
        <Title order={2} id="teams-heading" className={pageClasses.pageTitle}>
          Teams
        </Title>
        <Card withBorder radius="md" padding="md" maw={420}>
          <PublicSeasonSelect value={seasonId || null} onChange={setSeason} id="teams-season-id" />
        </Card>
        {!seasonId && <EmptyMessage>Select a Season to view its teams.</EmptyMessage>}
        {loading && <LoadingIndicator label="Loading teams…" />}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {data && data.teams.length === 0 && (
          <EmptyMessage>{data.message ?? 'No teams are registered for this Season yet.'}</EmptyMessage>
        )}
        {data && data.teams.length > 0 && (
          <Card withBorder padding={0} className={classes.teamCard}>
            <Table.ScrollContainer minWidth={520} type="native">
              <Table striped={false} highlightOnHover verticalSpacing={10} className={classes.table}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th className={classes.th}>Team</Table.Th>
                    <Table.Th className={`${classes.th} ${classes.num}`} title="Rostered players">Players</Table.Th>
                    <Table.Th className={`${classes.th} ${classes.num}`} title="Games played">GP</Table.Th>
                    <Table.Th className={`${classes.th} ${classes.num}`} title="Wins">W</Table.Th>
                    <Table.Th className={`${classes.th} ${classes.num}`} title="Losses">L</Table.Th>
                    <Table.Th className={`${classes.th} ${classes.num}`} title="Points scored per game">PPG</Table.Th>
                    <Table.Th className={`${classes.th} ${classes.num}`} title="Points allowed per game">OPP PPG</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {data.teams.map((t) => (
                    <Table.Tr key={t.teamId}>
                      <Table.Td className={classes.player}>
                        <TeamLink teamId={t.teamId} name={t.name} strong />
                      </Table.Td>
                      <Table.Td className={classes.num}>{t.rosterSize}</Table.Td>
                      <Table.Td className={classes.num}>{t.record.gamesPlayed}</Table.Td>
                      <Table.Td className={`${classes.num} ${classes.pts}`}>{t.record.wins}</Table.Td>
                      <Table.Td className={classes.num}>{t.record.losses}</Table.Td>
                      <Table.Td className={classes.num}>
                        {t.record.gamesPlayed ? perGame(t.record.pointsFor, t.record.gamesPlayed).toFixed(1) : '—'}
                      </Table.Td>
                      <Table.Td className={classes.num}>
                        {t.record.gamesPlayed ? perGame(t.record.pointsAgainst, t.record.gamesPlayed).toFixed(1) : '—'}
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
