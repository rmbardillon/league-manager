/**
 * Admin dashboard.
 *
 * Administrators get a live overview of the league: every League with its
 * Seasons, and for the selected Season today's games, games that still need a
 * score, upcoming games, recent results and the standings, plus shortcuts to
 * the most common tasks. Team Managers (who cannot read league-wide data) get a
 * short welcome with a link to their roster.
 *
 * The sidebar already lists every management page, so the dashboard shows
 * information instead of repeating that navigation.
 */
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Anchor,
  Badge,
  Button,
  Card,
  Group,
  Progress,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { gamesApi, leaguesApi, publicApi, seasonsApi } from '../../api/index.js';
import type { GameSummary, LeagueSummary, SeasonSummary, StandingEntry } from '../../api/index.js';
import { useAuth } from '../../auth/AuthContext.js';
import { useAsync } from '../../hooks/useAsync.js';
import { EmptyMessage, ErrorMessage, LoadingIndicator } from '../../components/Feedback.js';
import { formatDay, gameDay, groupGames, localToday, pickDefaultSeason } from './dashboardLogic.js';
import { readRemembered, writeRemembered } from '../../components/selectors/autoSelect.js';
import classes from './ManageHome.module.css';

interface LeagueWithSeasons {
  league: LeagueSummary;
  seasons: SeasonSummary[];
}

interface SeasonData {
  games: GameSummary[];
  teamCount: number;
  /** Null when standings could not be loaded; the rest of the dashboard still shows. */
  standings: StandingEntry[] | null;
}

function Panel({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}): JSX.Element {
  return (
    <Card withBorder radius="md" padding="md">
      <Stack gap="sm">
        <Group justify="space-between" wrap="nowrap">
          <Text className={classes.panelTitle}>{title}</Text>
          {action}
        </Group>
        {children}
      </Stack>
    </Card>
  );
}

function StatTile({
  label,
  value,
  hint,
  color,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  color?: string;
}): JSX.Element {
  return (
    <Card withBorder radius="md" padding="md">
      <Text size="xs" tt="uppercase" fw={700} c="dimmed">
        {label}
      </Text>
      <Text className={classes.statValue} c={color}>
        {value}
      </Text>
      {hint ? (
        <Text size="xs" c="dimmed">
          {hint}
        </Text>
      ) : null}
    </Card>
  );
}

function GameRow({ game, showDate }: { game: GameSummary; showDate?: boolean }): JSX.Element {
  const completed = game.status === 'completed';
  const when = [showDate ? formatDay(gameDay(game)) : null, game.startTime]
    .filter(Boolean)
    .join(' · ');
  return (
    <Group justify="space-between" wrap="nowrap" gap="sm" className={classes.gameRow}>
      <Stack gap={0} style={{ minWidth: 0 }}>
        <Text fw={600} size="sm" truncate>
          {game.awayTeamName} @ {game.homeTeamName}
        </Text>
        <Text size="xs" c="dimmed" truncate>
          {[when, game.venue].filter(Boolean).join(' · ') || 'Time and venue not set'}
        </Text>
      </Stack>
      {completed ? (
        <Text fw={700} size="sm" style={{ whiteSpace: 'nowrap' }}>
          {game.awayScore}–{game.homeScore}
        </Text>
      ) : (
        <Badge variant="light" color="gray" radius="sm">
          Scheduled
        </Badge>
      )}
    </Group>
  );
}

function GameList({
  games,
  empty,
  showDate,
}: {
  games: GameSummary[];
  empty: string;
  showDate?: boolean;
}): JSX.Element {
  if (games.length === 0) return <EmptyMessage>{empty}</EmptyMessage>;
  return (
    <Stack gap={0}>
      {games.map((g) => (
        <GameRow key={g.id} game={g} showDate={showDate} />
      ))}
    </Stack>
  );
}

function LeaguesPanel({
  data,
  selectedSeasonId,
  onSelect,
}: {
  data: LeagueWithSeasons[];
  selectedSeasonId: string | null;
  onSelect: (seasonId: string) => void;
}): JSX.Element {
  return (
    <Panel
      title="Leagues"
      action={
        <Button component={Link} to="/manage/seasons" size="compact-sm" variant="subtle">
          Manage seasons
        </Button>
      }
    >
      {data.length === 0 ? (
        <EmptyMessage>No leagues yet.</EmptyMessage>
      ) : (
        <Stack gap="sm">
          {data.map(({ league, seasons }) => (
            <Group key={league.id} justify="space-between" align="flex-start" wrap="nowrap">
              <Text fw={700}>{league.name}</Text>
              <Group gap={6} justify="flex-end">
                {seasons.length === 0 ? (
                  <Text size="sm" c="dimmed">
                    No seasons
                  </Text>
                ) : (
                  seasons.map((s) => (
                    <Badge
                      key={s.id}
                      component="button"
                      type="button"
                      variant={s.id === selectedSeasonId ? 'filled' : 'light'}
                      color={s.closed ? 'gray' : 'nba-blue'}
                      radius="sm"
                      className={classes.seasonBadge}
                      aria-pressed={s.id === selectedSeasonId}
                      onClick={() => onSelect(s.id)}
                    >
                      {s.name}
                      {s.closed ? ' (closed)' : ''}
                    </Badge>
                  ))
                )}
              </Group>
            </Group>
          ))}
        </Stack>
      )}
    </Panel>
  );
}

function StandingsPanel({ standings }: { standings: StandingEntry[] | null }): JSX.Element {
  return (
    <Panel
      title="Standings"
      action={
        <Button component={Link} to="/standings" size="compact-sm" variant="subtle">
          Public view
        </Button>
      }
    >
      {standings === null ? (
        <EmptyMessage>Standings are unavailable right now.</EmptyMessage>
      ) : standings.length === 0 ? (
        <EmptyMessage>No standings yet. They appear once games are completed.</EmptyMessage>
      ) : (
        <Table verticalSpacing={4} horizontalSpacing="xs">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>#</Table.Th>
              <Table.Th>Team</Table.Th>
              <Table.Th ta="right">W</Table.Th>
              <Table.Th ta="right">L</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {standings.slice(0, 8).map((s) => (
              <Table.Tr key={s.teamId}>
                <Table.Td>{s.rank}</Table.Td>
                <Table.Td>{s.teamName}</Table.Td>
                <Table.Td ta="right">{s.wins}</Table.Td>
                <Table.Td ta="right">{s.losses}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Panel>
  );
}

function SeasonOverview({
  seasonId,
  season,
}: {
  seasonId: string;
  season: SeasonSummary | null;
}): JSX.Element {
  const loader = useCallback(
    async (signal: AbortSignal): Promise<SeasonData> => {
      const [games, teams, standings] = await Promise.all([
        gamesApi.list(seasonId, signal),
        seasonsApi.teams(seasonId, signal),
        publicApi
          .standings(seasonId, signal)
          .then((p) => p.standings)
          .catch(() => null),
      ]);
      return { games, teamCount: teams.length, standings };
    },
    [seasonId],
  );
  const { data, loading, error } = useAsync<SeasonData>(loader, `season:${seasonId}`);
  const today = localToday();
  const groups = useMemo(() => (data ? groupGames(data.games, today) : null), [data, today]);

  if (loading) return <LoadingIndicator label="Loading season overview…" />;
  if (error) return <ErrorMessage>{error}</ErrorMessage>;
  if (!data || !groups) return <></>;

  const progress = groups.total === 0 ? 0 : Math.round((groups.completed / groups.total) * 100);

  return (
    <Stack gap="md">
      {groups.drafts.length > 0 ? (
        <Card withBorder radius="md" padding="sm" className={classes.notice}>
          <Group justify="space-between" wrap="nowrap">
            <Text size="sm">
              {groups.drafts.length} game{groups.drafts.length === 1 ? '' : 's'} in a draft
              schedule. Players and fans cannot see them until you submit it.
            </Text>
            <Button component={Link} to="/manage/schedule" size="compact-sm">
              Review draft
            </Button>
          </Group>
        </Card>
      ) : null}

      <SimpleGrid cols={{ base: 2, md: 4 }} spacing="md">
        <StatTile label="Teams" value={data.teamCount} hint={season?.name} />
        <StatTile label="Games today" value={groups.today.length} hint={formatDay(today)} />
        <StatTile
          label="Played"
          value={`${groups.completed}/${groups.total}`}
          hint={groups.cancelled > 0 ? `${groups.cancelled} cancelled` : undefined}
        />
        <StatTile
          label="Needs a score"
          value={groups.needsScore.length}
          color={groups.needsScore.length > 0 ? 'nba-red' : undefined}
          hint="Past games with no result"
        />
      </SimpleGrid>

      {groups.total > 0 ? (
        <Progress value={progress} aria-label={`Season ${progress}% played`} size="sm" />
      ) : null}

      <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
        <Panel
          title="Today's games"
          action={
            <Button component={Link} to="/manage/games" size="compact-sm" variant="subtle">
              All games
            </Button>
          }
        >
          <GameList games={groups.today} empty="No games scheduled for today." />
        </Panel>

        <Panel title="Needs a score">
          <GameList games={groups.needsScore} empty="All past games have results." showDate />
        </Panel>

        <Panel title="Upcoming (next 7 days)">
          <GameList games={groups.upcoming} empty="Nothing scheduled this week." showDate />
        </Panel>

        <StandingsPanel standings={data.standings} />

        <Panel title="Recent results">
          <GameList games={groups.recentResults} empty="No completed games yet." showDate />
        </Panel>
      </SimpleGrid>
    </Stack>
  );
}

function AdminDashboard(): JSX.Element {
  const loader = useCallback(async (signal: AbortSignal): Promise<LeagueWithSeasons[]> => {
    const leagues = await leaguesApi.list(signal);
    return Promise.all(
      leagues.map(async (league) => ({
        league,
        seasons: await leaguesApi.seasons(league.id, signal),
      })),
    );
  }, []);
  const { data, loading, error } = useAsync<LeagueWithSeasons[]>(loader, 'dashboard-leagues');
  const [chosenSeasonId, setChosenSeasonIdState] = useState<string | null>(null);

  const allSeasons = useMemo(() => (data ?? []).flatMap((l) => l.seasons), [data]);
  // Start on the Season last chosen on any management page, else the current one.
  const defaultSeason = useMemo(() => {
    const remembered = readRemembered('season');
    return (
      allSeasons.find((s) => s.id === remembered) ?? pickDefaultSeason(allSeasons, localToday())
    );
  }, [allSeasons]);
  // Remember the choice (and its League) so the other pages open on it too.
  const setChosenSeasonId = useCallback(
    (id: string) => {
      setChosenSeasonIdState(id);
      writeRemembered('season', id);
      const owner = (data ?? []).find((l) => l.seasons.some((s) => s.id === id));
      if (owner) writeRemembered('league', owner.league.id);
    },
    [data],
  );
  const selectedId = chosenSeasonId ?? defaultSeason?.id ?? null;
  const selected = allSeasons.find((s) => s.id === selectedId) ?? null;

  const selectData = (data ?? []).map(({ league, seasons }) => ({
    group: league.name,
    items: seasons.map((s) => ({
      value: s.id,
      label: s.closed ? `${s.name} (closed)` : s.name,
    })),
  }));

  if (loading) return <LoadingIndicator label="Loading dashboard…" />;
  if (error) return <ErrorMessage>{error}</ErrorMessage>;

  return (
    <Stack gap="lg">
      {allSeasons.length > 0 ? (
        <Select
          label="Season"
          aria-label="Season"
          data={selectData}
          value={selectedId}
          onChange={(v) => v && setChosenSeasonId(v)}
          allowDeselect={false}
          searchable
          maw={360}
        />
      ) : null}

      <LeaguesPanel data={data ?? []} selectedSeasonId={selectedId} onSelect={setChosenSeasonId} />

      {selectedId ? (
        <SeasonOverview key={selectedId} seasonId={selectedId} season={selected} />
      ) : (
        <Card withBorder radius="md" padding="lg">
          <Stack gap="xs" align="flex-start">
            <Text fw={700}>Get started</Text>
            <Text size="sm" c="dimmed">
              Create a season, then add teams and schedule games.
            </Text>
            <Button component={Link} to="/manage/seasons">
              Create a season
            </Button>
          </Stack>
        </Card>
      )}

      <Panel title="Quick actions">
        <Group gap="sm">
          <Button component={Link} to="/manage/games" variant="light">
            Add or score a game
          </Button>
          <Button component={Link} to="/manage/schedule" variant="light">
            Generate schedule
          </Button>
          <Button component={Link} to="/manage/statistics" variant="light">
            Record statistics
          </Button>
          <Button component={Link} to="/manage/awards" variant="light">
            Publish awards
          </Button>
          <Button component={Link} to="/manage/batch-upload" variant="light">
            Import teams and players
          </Button>
        </Group>
      </Panel>
    </Stack>
  );
}

function TeamManagerWelcome(): JSX.Element {
  return (
    <Card withBorder radius="md" padding="lg">
      <Stack gap="xs" align="flex-start">
        <Text fw={700}>Manage your team</Text>
        <Text size="sm" c="dimmed">
          Assign players to your team and manage jersey numbers. League-wide pages are available to
          Administrators.
        </Text>
        <Anchor component={Link} to="/manage/roster">
          Open roster
        </Anchor>
      </Stack>
    </Card>
  );
}

export function ManageHome(): JSX.Element {
  const { user, isAdmin } = useAuth();
  return (
    <section aria-labelledby="manage-heading">
      <Stack gap="lg">
        <Stack gap={4}>
          <Title order={2} id="manage-heading" className={classes.title}>
            Dashboard
          </Title>
          <Group gap="xs">
            <Text c="dimmed">Signed in as</Text>
            <Text fw={700}>{user?.username}</Text>
            <Badge variant="light" color={user?.role ? 'nba-blue' : 'gray'} radius="sm">
              {user?.role ?? 'No role assigned'}
            </Badge>
          </Group>
        </Stack>
        {isAdmin ? <AdminDashboard /> : <TeamManagerWelcome />}
      </Stack>
    </section>
  );
}
