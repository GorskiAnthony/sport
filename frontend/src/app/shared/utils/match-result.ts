import { Match } from '../../core/models/match.model';

/** Un nul y appelle des tirs au but : tout sauf les matchs de poule. */
export function isKnockoutPhase(phase: string | null): boolean {
  return !!phase && !phase.startsWith('Groupe ') && phase !== 'Poule unique';
}

export function winnerTeamId(match: Match): number | null {
  if (match.status === 'FORFEIT') {
    return match.forfeitedTeamId === match.homeTeam.id ? match.awayTeam.id : match.homeTeam.id;
  }
  if (match.homeScore === null || match.awayScore === null) return null;
  const difference = match.homeScore - match.awayScore || (match.homePenalties ?? 0) - (match.awayPenalties ?? 0);
  if (difference === 0) return null;
  return difference > 0 ? match.homeTeam.id : match.awayTeam.id;
}

/** « t.a.b. 4-3 », ou chaîne vide sans tirs au but. */
export function penaltiesLabel(match: Match): string {
  return match.homePenalties != null && match.awayPenalties != null
    ? `t.a.b. ${match.homePenalties}-${match.awayPenalties}`
    : '';
}
