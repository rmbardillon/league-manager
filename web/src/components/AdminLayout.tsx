/**
 * Admin shell: a Mantine AppShell with a slim top bar and a left sidebar that
 * groups the management pages. It is separate from the public {@link Layout}.
 *
 * Authentication is enforced here for every `/manage/*` route. Individual
 * routes still add `requireAdmin` where a page is Administrator-only, and the
 * sidebar hides those entries from non-admin users (e.g. Team Managers).
 */
import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AppShell,
  Badge,
  Box,
  Burger,
  Button,
  Group,
  NavLink as SidebarLink,
  ScrollArea,
  Stack,
  Text,
} from '@mantine/core';
import { useAuth } from '../auth/AuthContext.js';
import { ProtectedRoute } from '../auth/ProtectedRoute.js';
import { ColorSchemeToggle } from './Layout.js';
import classes from './Layout.module.css';

interface AdminLink {
  to: string;
  label: string;
  adminOnly: boolean;
  end?: boolean;
}

interface AdminSection {
  title: string;
  links: AdminLink[];
}

const SECTIONS: AdminSection[] = [
  {
    title: 'Overview',
    links: [{ to: '/manage', label: 'Dashboard', adminOnly: false, end: true }],
  },
  {
    title: 'League setup',
    links: [
      { to: '/manage/seasons', label: 'Seasons', adminOnly: true },
      { to: '/manage/teams', label: 'Teams', adminOnly: true },
      { to: '/manage/players', label: 'Players', adminOnly: true },
      { to: '/manage/roster', label: 'Roster', adminOnly: false },
      { to: '/manage/batch-upload', label: 'Batch Upload', adminOnly: true },
    ],
  },
  {
    title: 'Competition',
    links: [
      { to: '/manage/schedule', label: 'Schedule', adminOnly: true },
      { to: '/manage/games', label: 'Games', adminOnly: true },
      { to: '/manage/tournaments', label: 'Tournaments', adminOnly: true },
      { to: '/manage/playoffs', label: 'Playoffs', adminOnly: true },
    ],
  },
  {
    title: 'Results',
    links: [
      { to: '/manage/statistics', label: 'Statistics', adminOnly: true },
      { to: '/manage/awards', label: 'Awards', adminOnly: true },
    ],
  },
];

function isActive(pathname: string, link: AdminLink): boolean {
  return link.end
    ? pathname === link.to
    : pathname === link.to || pathname.startsWith(`${link.to}/`);
}

function AdminShell(): JSX.Element {
  const { isAdmin, user, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [opened, setOpened] = useState(false);

  const handleSignOut = async (): Promise<void> => {
    try {
      await signOut();
    } finally {
      navigate('/', { replace: true });
    }
  };

  return (
    <>
      <a className={classes.skipLink} href="#main-content">
        Skip to main content
      </a>
      <AppShell
        header={{ height: 60 }}
        navbar={{ width: 260, breakpoint: 'sm', collapsed: { mobile: !opened } }}
        padding="lg"
      >
        <AppShell.Header className={classes.appHeader}>
          <Group h="100%" px="md" justify="space-between" wrap="nowrap">
            <Group gap="sm" wrap="nowrap">
              <Burger
                opened={opened}
                onClick={() => setOpened((o) => !o)}
                hiddenFrom="sm"
                size="sm"
                color="white"
                aria-label="Toggle navigation"
              />
              <Box className={classes.brandMark} aria-hidden="true">
                LM
              </Box>
              <Text component="h1" className={classes.wordmark}>
                League Admin
              </Text>
            </Group>
            <Group gap="sm" wrap="nowrap">
              <Button component={Link} to="/" variant="subtle" color="gray.0" size="sm" visibleFrom="xs">
                View public site
              </Button>
              <ColorSchemeToggle />
              <Text size="sm" className={classes.headerUser} visibleFrom="sm">
                {user?.username}
              </Text>
              <Button
                variant="filled"
                color="nba-red"
                size="sm"
                onClick={() => void handleSignOut()}
              >
                Sign out
              </Button>
            </Group>
          </Group>
        </AppShell.Header>

        <AppShell.Navbar p="md">
          <AppShell.Section grow component={ScrollArea}>
            <nav aria-label="Admin">
              <Stack gap="lg">
                {SECTIONS.map((section) => {
                  const links = section.links.filter((l) => !l.adminOnly || isAdmin);
                  if (links.length === 0) return null;
                  return (
                    <Stack key={section.title} gap={2}>
                      <Text size="xs" fw={700} tt="uppercase" c="dimmed" px="sm" pb={4}>
                        {section.title}
                      </Text>
                      {links.map((link) => (
                        <SidebarLink
                          key={link.to}
                          component={Link}
                          to={link.to}
                          label={link.label}
                          active={isActive(pathname, link)}
                          onClick={() => setOpened(false)}
                          variant="filled"
                          style={{ borderRadius: 'var(--mantine-radius-sm)' }}
                        />
                      ))}
                    </Stack>
                  );
                })}
              </Stack>
            </nav>
          </AppShell.Section>
          <AppShell.Section pt="md">
            <Badge variant="light" color={user?.role ? 'nba-blue' : 'gray'} radius="sm">
              {user?.role ?? 'No role assigned'}
            </Badge>
          </AppShell.Section>
        </AppShell.Navbar>

        <AppShell.Main id="main-content" className={classes.appMain}>
          <Outlet />
        </AppShell.Main>
      </AppShell>
    </>
  );
}

/** Auth-gated admin layout. Wrap all `/manage` routes in this. */
export function AdminLayout(): JSX.Element {
  return (
    <ProtectedRoute>
      <AdminShell />
    </ProtectedRoute>
  );
}
