import { isKnockoutPhase, penaltiesLabel, winnerTeamId } from './match-result';
import { Match } from '../../core/models/match.model';

const match = (over: Partial<Match>) =>
  ({ status: 'FINISHED', homeTeam: { id: 1 }, awayTeam: { id: 2 }, homeScore: 1, awayScore: 1, ...over }) as Match;

describe('résultat d’un match', () => {
  it('désigne le vainqueur au score', () => {
    expect(winnerTeamId(match({ homeScore: 3 }))).toBe(1);
    expect(winnerTeamId(match({ awayScore: 2 }))).toBe(2);
  });

  it('départage un nul aux tirs au but', () => {
    const shootout = match({ homePenalties: 2, awayPenalties: 4 });
    expect(winnerTeamId(shootout)).toBe(2);
    expect(penaltiesLabel(shootout)).toBe('t.a.b. 2-4');
  });

  it('ne désigne personne pour un nul sans tirs au but ou un match non joué', () => {
    expect(winnerTeamId(match({}))).toBeNull();
    expect(winnerTeamId(match({ homeScore: null, awayScore: null }))).toBeNull();
    expect(penaltiesLabel(match({}))).toBe('');
  });

  it('donne la victoire à l’adversaire d’une équipe forfait', () => {
    expect(winnerTeamId(match({ status: 'FORFEIT', forfeitedTeamId: 1 }))).toBe(2);
  });

  it('reconnaît les phases à élimination', () => {
    expect(isKnockoutPhase('Finale')).toBe(true);
    expect(isKnockoutPhase('Groupe B')).toBe(false);
    expect(isKnockoutPhase('Poule unique')).toBe(false);
    expect(isKnockoutPhase(null)).toBe(false);
  });
});
