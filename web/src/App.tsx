/**
 * Application root and route table.
 *
 * `App` is the composition root: it wraps the app in the {@link AuthProvider}
 * and a {@link BrowserRouter}, then renders {@link AppRoutes}. `AppRoutes` is
 * exported separately (without a router) so tests can mount it inside a
 * `MemoryRouter` at any initial path.
 *
 * Route map:
 *   - `/`            home (links to public views)
 *   - `/schedule`    public schedule (Req 10.1, 10.6)
 *   - `/results`     public results (Req 10.3, 10.6)
 *   - `/standings`   public standings (Req 10.4, 10.6)
 *   - `/awards`      published awards (Req 13.15)
 *   - `/signin`      credential sign-in (Req 1.1)
 *   - `/manage`      admin area (AdminLayout with sidebar, auth-gated); home = dashboard
 *   - `/manage/teams`   Team management (Administrator-only, Req 3.1)
 *   - `/manage/players` roster management (auth-gated, Req 4.1)
 *   - `/manage/seasons`     Season management (Administrator-only, Req 8.1)
 *   - `/manage/tournaments` Tournament management (Administrator-only, Req 9.1)
 *   - `/manage/playoffs`    Playoff management (Administrator-only, Req 4.1)
 *   - `*`            not-found fallback
 */
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { theme } from './theme.js';
import { AuthProvider } from './auth/AuthContext.js';
import { ProtectedRoute } from './auth/ProtectedRoute.js';
import { Layout } from './components/Layout.js';
import { AdminLayout } from './components/AdminLayout.js';
import { HomePage } from './pages/HomePage.js';
import { SignInPage } from './pages/SignInPage.js';
import { NotFoundPage } from './pages/NotFoundPage.js';
import { SchedulePage } from './pages/public/SchedulePage.js';
import { ResultsPage } from './pages/public/ResultsPage.js';
import { BoxScorePage } from './pages/public/BoxScorePage.js';
import { StatsPage } from './pages/public/StatsPage.js';
import { PlayerPage } from './pages/public/PlayerPage.js';
import { TeamsPage as PublicTeamsPage } from './pages/public/TeamsPage.js';
import { TeamPage } from './pages/public/TeamPage.js';
import { StandingsPage } from './pages/public/StandingsPage.js';
import { AwardsPage } from './pages/public/AwardsPage.js';
import { ManageHome } from './pages/manage/ManageHome.js';
import { TeamsPage } from './pages/manage/TeamsPage.js';
import { PlayersPage } from './pages/manage/PlayersPage.js';
import { PlayersRegistryPage } from './pages/manage/PlayersRegistryPage.js';
import { SeasonsPage } from './pages/manage/SeasonsPage.js';
import { TournamentsPage } from './pages/manage/TournamentsPage.js';
import { PlayoffsPage } from './pages/manage/PlayoffsPage.js';
import { BatchUploadPage } from './pages/manage/BatchUploadPage.js';
import { GamesPage } from './pages/manage/GamesPage.js';
import { SchedulePage as ManageSchedulePage } from './pages/manage/SchedulePage.js';
import { StatisticsPage } from './pages/manage/StatisticsPage.js';
import { AwardsPage as ManageAwardsPage } from './pages/manage/AwardsPage.js';

/** The route table, router-agnostic so it can be mounted in tests. */
export function AppRoutes(): JSX.Element {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="schedule" element={<SchedulePage />} />
        <Route path="results" element={<ResultsPage />} />
        <Route path="results/:gameId" element={<BoxScorePage />} />
        <Route path="standings" element={<StandingsPage />} />
        <Route path="teams" element={<PublicTeamsPage />} />
        <Route path="teams/:teamId" element={<TeamPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="players/:playerId" element={<PlayerPage />} />
        <Route path="awards" element={<AwardsPage />} />
        <Route path="signin" element={<SignInPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="/manage" element={<AdminLayout />}>
        <Route index element={<ManageHome />} />
        <Route
          path="teams"
          element={
            <ProtectedRoute requireAdmin>
              <TeamsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="players"
          element={
            <ProtectedRoute requireAdmin>
              <PlayersRegistryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="roster"
          element={
            <ProtectedRoute>
              <PlayersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="seasons"
          element={
            <ProtectedRoute requireAdmin>
              <SeasonsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="tournaments"
          element={
            <ProtectedRoute requireAdmin>
              <TournamentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="playoffs"
          element={
            <ProtectedRoute requireAdmin>
              <PlayoffsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="batch-upload"
          element={
            <ProtectedRoute requireAdmin>
              <BatchUploadPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="games"
          element={
            <ProtectedRoute requireAdmin>
              <GamesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="schedule"
          element={
            <ProtectedRoute requireAdmin>
              <ManageSchedulePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="statistics"
          element={
            <ProtectedRoute requireAdmin>
              <StatisticsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="awards"
          element={
            <ProtectedRoute requireAdmin>
              <ManageAwardsPage />
            </ProtectedRoute>
          }
        />
      </Route>
      <Route path="*" element={<Layout />}>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

/** Composition root: auth + router + routes. */
export function App(): JSX.Element {
  return (
    <MantineProvider theme={theme} defaultColorScheme="light">
      <Notifications position="top-right" />
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </MantineProvider>
  );
}
