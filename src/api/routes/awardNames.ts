/**
 * Attach player display names to Awards for API responses, so no client has to
 * show (or separately resolve) raw player ids.
 */
import type { Award } from '../../domain/types.js';
import type { Executor } from '../../repositories/executor.js';
import { playerRepository } from '../../repositories/index.js';

export interface AwardPlayer {
  playerId: string;
  name: string;
}

/** An Award plus its players' names, in `playerIds` order. */
export type AwardWithPlayers = Award & { players: AwardPlayer[] };

export async function withPlayerNames(awards: Award[], ex: Executor): Promise<AwardWithPlayers[]> {
  const names = new Map<string, string>();
  for (const id of new Set(awards.flatMap((a) => a.playerIds))) {
    names.set(id, (await playerRepository.findById(id, ex))?.name ?? 'Unknown player');
  }
  return awards.map((a) => ({
    ...a,
    players: a.playerIds.map((playerId) => ({ playerId, name: names.get(playerId)! })),
  }));
}
