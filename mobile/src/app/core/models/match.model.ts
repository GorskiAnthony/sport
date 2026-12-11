import { Team } from './team.model';

// Sous-ensemble de frontend/src/app/core/models/match.model.ts — seuls les champs affichés dans
// l'écran de score en direct et les écrans arbitre.
export type MatchStatus = 'SCHEDULED' | 'ONGOING' | 'FINISHED' | 'FORFEIT';
export type TeamSide = 'HOME' | 'AWAY';

export interface Match {
  id: number;
  tournamentId: number;
  tournamentName: string;
  homeTeam: Team;
  awayTeam: Team;
  homeScore: number | null;
  awayScore: number | null;
  homePenalties?: number | null;
  awayPenalties?: number | null;
  homeFairPlay: number | null;
  awayFairPlay: number | null;
  forfeitedTeamId: number | null;
  phase: string | null;
  date: string | null;
  venue: string | null;
  status: MatchStatus;
}

export interface MatchScoreRequest {
  homeScore: number;
  awayScore: number;
  homePenalties?: number;
  awayPenalties?: number;
}
