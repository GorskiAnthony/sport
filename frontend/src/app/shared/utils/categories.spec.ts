import { describe, expect, it } from 'vitest';
import { categoriesForSport, defaultTeamCategory, normalizeCategoryLabel } from './categories';
import { computeStandings } from './standings';
import { toPoints } from './scoring';

const ids = (sport: string, current?: string) => categoriesForSport(sport, current).map((c) => c.id);

describe('categoriesForSport', () => {
  it('propose la grille du sport, avec Loisir', () => {
    expect(ids('volleyball')).toContain('m13');
    expect(ids('volleyball')).not.toContain('u13');
    expect(ids('basketball')).toContain('u21');
    expect(ids('inconnu')).toContain('loisir');
  });

  it("conserve une valeur déjà enregistrée, sans doublon", () => {
    expect(ids('volleyball', 'u15')).toContain('u15');
    expect(ids('football', 'U15').filter((id) => id === 'u15')).toHaveLength(1);
  });

  it('choisit une catégorie d’équipe cohérente', () => {
    expect(defaultTeamCategory('rugby', 'm10')).toBe('M10');
    expect(defaultTeamCategory('judo', '')).toBe('Baby');
    expect(normalizeCategoryLabel('poussin')).toBe('Poussin');
  });
});

describe('barème', () => {
  const team = (id: number, name: string) => ({ id, name });
  const home = team(1, 'A');
  const away = team(2, 'B');
  const match = { status: 'FINISHED', homeTeam: home, awayTeam: away, homeScore: 80, awayScore: 60, homeFairPlay: null, awayFairPlay: null };
  const input = { teams: [home, away], matches: [match] } as unknown as Parameters<typeof computeStandings>[0];

  it('applique le barème du tournoi, ou 3 / 1 / 0 par défaut', () => {
    expect(computeStandings({ ...input, pointsWin: 2, pointsDraw: 0, pointsLoss: 1 }).map((s) => s.pts)).toEqual([2, 1]);
    expect(computeStandings(input).map((s) => s.pts)).toEqual([3, 0]);
  });

  it('ignore une saisie vide ou hors limites', () => {
    expect([toPoints('', 3), toPoints('11', 3), toPoints('0', 3)]).toEqual([3, 3, 0]);
  });
});

describe('départage', () => {
  const team = (id: number, name: string) => ({ id, name });
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map((name, i) => team(i + 1, name));
  const match = (homeTeam: object, awayTeam: object, homeScore: number, awayScore: number) => ({
    status: 'FINISHED', homeTeam, awayTeam, homeScore, awayScore, homeFairPlay: null, awayFairPlay: null,
  });

  it('applique la confrontation directe à égalité parfaite', () => {
    const rows = computeStandings({
      teams: [a, b, c, d],
      matches: [match(b, a, 1, 0), match(a, c, 1, 0), match(d, b, 1, 0)],
    } as unknown as Parameters<typeof computeStandings>[0]);
    const names = rows.map((r) => r.name);

    expect(names.indexOf('B')).toBeLessThan(names.indexOf('A'));
  });
});
