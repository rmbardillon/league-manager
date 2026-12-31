/**
 * A team name linking to the public team page. Falls back to plain text when
 * the team id is unknown (e.g. a team that was deleted).
 */
import { Link } from 'react-router-dom';
import { Anchor } from '@mantine/core';

export interface TeamLinkProps {
  teamId: string | null | undefined;
  name: string;
  /** Bold, for headings and scorelines. */
  strong?: boolean;
}

export function TeamLink({ teamId, name, strong }: TeamLinkProps): JSX.Element {
  if (!teamId) return <>{name || '—'}</>;
  return (
    <Anchor
      component={Link}
      to={`/teams/${encodeURIComponent(teamId)}`}
      inherit
      fw={strong ? 700 : undefined}
    >
      {name || '—'}
    </Anchor>
  );
}
